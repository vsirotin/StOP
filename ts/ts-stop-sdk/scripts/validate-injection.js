#!/usr/bin/env node
'use strict';

/**
 * validate-injection.js — CLI tool to validate a behaviour injection against
 * its base FA definition (rules I1–I12).
 *
 * This is the command-line counterpart of the InjectionValidator class of
 * @vsirotin/ts-stop. It loads the base definition (compact or extended) and
 * the injection from JSON files, runs all rules, and prints the report in the
 * format of validate-fa.js.
 *
 * Usage:
 *   node validate-injection.js <base.json> <injection.json> [output.json]
 *        [--actions=<a,b,...>] [--known-commands=<x,y,...>]
 *
 * Parameters:
 *   base.json        — the base FA definition.
 *   injection.json   — the injection: { "replacements": [...], "sfsm-commands": [...] }.
 *   output.json      — (Optional) Path for the validation report. If omitted,
 *                      the report is printed to stdout.
 *   --actions        — the action names the host executes (rule I7 is checked
 *                      only with this option).
 *   --known-commands — the commands executed by the host's receivers
 *                      (default: the commands of the base definition).
 *
 * Report: { valid, errorCount, warningCount, errors: [{ rule, message, faName, item }], warnings: [...] }
 *
 * Exit codes:
 *   0 — valid (no errors; warnings are allowed).
 *   1 — validation errors found, or usage/file/parse error.
 */

console.error('validate-injection: not implemented');
process.exit(1);
