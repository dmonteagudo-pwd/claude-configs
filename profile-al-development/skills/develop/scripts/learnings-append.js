#!/usr/bin/env node
// learnings-append.js — validates the retrospective that /develop writes to
// .dev/<task-slug>/06-retrospective.json and appends its entries to the user-level learnings log
// (~/.claude/review-learnings/learnings.jsonl). A project overlay aggregates that log and turns
// recurrent findings into rule, prompt or template changes (e.g. /pwe-learnings).
//
// Usage:
//   node learnings-append.js <path to 06-retrospective.json>
//
// The log is machine-scoped and shared by every workspace on this machine, so it must hold no
// source code, customer names, personal data or secrets. Entries that look like they do are
// rejected with a message saying which field to rewrite; nothing is written until all pass.
// REVIEW_LEARNINGS_LOG overrides the log path (tests).
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const LOG = process.env.REVIEW_LEARNINGS_LOG
    || path.join(os.homedir(), '.claude', 'review-learnings', 'learnings.jsonl');

const REVIEWERS = ['spec', 'security', 'al-expert', 'performance', 'test-coverage'];
const SEVERITIES = ['CRITICAL', 'HIGH', 'MINOR'];
const DISPOSITIONS = ['fixed', 'deferred', 'rejected', 'discarded', 'user-decision'];
const SIGNALS = ['review_iterations', 'integration_compile_rounds', 'context_gap', 'plan_deviation'];

const TOPIC = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// A citation names where the rule lives, never where the defect was: a rule file and section,
// an analyzer or compiler code, a Microsoft Learn URL, or the literal "no-rule".
const CITE = /^(?:no-rule|[\w.-]+\.md(?:#[\w.-]+)?|(?:AA|AL|AS|AW|PTE|LC)\d{4}|https:\/\/learn\.microsoft\.com\/\S+)$/;

// Content that must not reach a machine-wide log.
const FORBIDDEN = [
    { re: /[\w.+-]+@[\w-]+\.[\w.-]+/, why: 'e-mail address' },
    { re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, why: 'GUID' },
    { re: /\b[\w-]+\.al\b/i, why: 'AL file name (name the pattern, not the file)' },
    { re: /:\d+\b/, why: 'line reference (File:Line belongs in 03-code-review.md)' },
    { re: /[A-Za-z]:[\\/]|\/(?:c|home|Users)\//, why: 'file-system path' },
    { re: /https?:\/\/(?!learn\.microsoft\.com)/, why: 'URL other than Microsoft Learn' },
    { re: /ghp_|github_pat_|sk-ant-|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-/, why: 'credential' },
    { re: /[{};]\s*$|:=|\bbegin\b[\s\S]*\bend\b/i, why: 'source code' },
];

function fail(msg) {
    process.stderr.write(`[learnings] ${msg}\n`);
    process.exit(1);
}

function checkText(value, field, max, errors) {
    if (value === undefined || value === null || value === '') return;
    const s = String(value);
    if (s.length > max) errors.push(`${field}: ${s.length} characters, max ${max}`);
    for (const { re, why } of FORBIDDEN) {
        if (re.test(s)) errors.push(`${field}: contains ${why}. Rewrite it as a generic pattern.`);
    }
}

function category(e) {
    if (e.kind === 'process') return e.signal === 'context_gap' ? 'CONTEXT_GAP' : 'PROCESS';
    if (e.disposition === 'discarded') return 'FALSE_POSITIVE';
    if (e.axis === 1) return 'SPEC_GAP';
    return e.cite === 'no-rule' ? 'RULE_GAP' : 'RULE_INEFFECTIVE';
}

function validate(e, i) {
    const errors = [];
    const at = `entries[${i}]`;
    if (!e || typeof e !== 'object') return [`${at}: not an object`];
    if (!TOPIC.test(String(e.topic || '')) || String(e.topic).length > 60) {
        errors.push(`${at}.topic: kebab-case, max 60 characters (e.g. "setloadfields-missing")`);
    }
    if (e.kind === 'finding') {
        if (![1, 2].includes(e.axis)) errors.push(`${at}.axis: 1 (spec) or 2 (technical)`);
        if (!REVIEWERS.includes(e.reviewer)) errors.push(`${at}.reviewer: one of ${REVIEWERS.join(', ')}`);
        if (e.axis === 1 && e.reviewer !== 'spec') errors.push(`${at}: axis 1 findings come from reviewer "spec"`);
        if (!SEVERITIES.includes(e.severity)) errors.push(`${at}.severity: one of ${SEVERITIES.join(', ')}`);
        if (!DISPOSITIONS.includes(e.disposition)) errors.push(`${at}.disposition: one of ${DISPOSITIONS.join(', ')}`);
        if (!CITE.test(String(e.cite || ''))) {
            errors.push(`${at}.cite: rule file and section (al-data-access.md#setloadfields), analyzer code (AA0139), Learn URL, or "no-rule"`);
        }
    } else if (e.kind === 'process') {
        if (!SIGNALS.includes(e.signal)) errors.push(`${at}.signal: one of ${SIGNALS.join(', ')}`);
        checkText(e.value, `${at}.value`, 200, errors);
    } else {
        errors.push(`${at}.kind: "finding" or "process"`);
    }
    checkText(e.note, `${at}.note`, 200, errors);
    return errors;
}

function readExisting() {
    if (!fs.existsSync(LOG)) return new Set();
    const seen = new Set();
    for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
            const x = JSON.parse(line);
            if (x.type === 'learning') seen.add(`${x.ws}|${x.task}|${x.fingerprint}`);
        } catch { /* a corrupt line never blocks an append */ }
    }
    return seen;
}

// --topics: the topics already recorded, so a new run reuses them and recurrence is detected.
function listTopics() {
    if (!fs.existsSync(LOG)) { process.stdout.write('(no topics recorded yet)\n'); return; }
    const topics = new Map();
    for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
            const x = JSON.parse(line);
            if (x.type !== 'learning') continue;
            const key = `${x.topic}\t${x.kind === 'finding' ? x.reviewer : x.signal}`;
            topics.set(key, (topics.get(key) || 0) + 1);
        } catch { /* skip corrupt line */ }
    }
    const rows = [...topics.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    process.stdout.write(rows.length ? rows.map(([k, n]) => `${k}\t${n}`).join('\n') + '\n' : '(no topics recorded yet)\n');
}

// ------------------------------------------------------------------------- main
const file = process.argv[2];
if (file === '--topics') { listTopics(); process.exit(0); }
if (!file) fail('Usage: learnings-append.js <path to 06-retrospective.json> | --topics');
if (!fs.existsSync(file)) fail(`File not found: ${file}`);

let doc;
try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { fail(`Invalid JSON in ${file}: ${err.message}`); }

const task = String(doc.task || '');
if (!TOPIC.test(task)) fail('task: the kebab-case task slug');
if (!Array.isArray(doc.entries)) fail('entries: an array (empty when the run produced nothing to learn)');

const errors = doc.entries.flatMap(validate);
if (errors.length) fail(`${errors.length} problem(s), nothing written:\n  - ${errors.join('\n  - ')}`);

// The workspace is recorded as a short hash: it lets the report count distinct workspaces
// without writing a customer's folder name into the log.
const ws = crypto.createHash('sha1').update(path.resolve(path.dirname(file), '..', '..').toLowerCase()).digest('hex').slice(0, 8);
const seen = readExisting();
const ts = new Date().toISOString();
const lines = [];
let skipped = 0;

doc.entries.forEach((e, i) => {
    const cat = category(e);
    const who = e.kind === 'finding' ? e.reviewer : e.signal;
    const fingerprint = [cat, who, e.topic, e.kind === 'finding' ? e.cite : '-'].join('|');
    if (seen.has(`${ws}|${task}|${fingerprint}`)) { skipped++; return; }
    seen.add(`${ws}|${task}|${fingerprint}`);
    const entry = {
        id: `lrn-${ts.replace(/\D/g, '').slice(0, 14)}-${i}-${crypto.randomBytes(2).toString('hex')}`,
        ts, type: 'learning', ws, task, category: cat, fingerprint, kind: e.kind, topic: e.topic,
    };
    if (e.kind === 'finding') Object.assign(entry, { axis: e.axis, reviewer: e.reviewer, severity: e.severity, cite: e.cite, disposition: e.disposition });
    else Object.assign(entry, { signal: e.signal, value: e.value ?? null });
    if (e.note) entry.note = String(e.note);
    lines.push(JSON.stringify(entry));
});

if (lines.length) {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.appendFileSync(LOG, lines.join('\n') + '\n');
}
process.stdout.write(`[learnings] ${lines.length} appended, ${skipped} already recorded for task ${task} -> ${LOG}\n`);
