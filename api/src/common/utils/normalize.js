"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canonicalName = exports.normalizeName = void 0;
// src/common/utils/normalize.ts
const normalizeName = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase();
exports.normalizeName = normalizeName;
const canonicalName = (value) => value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
exports.canonicalName = canonicalName;
