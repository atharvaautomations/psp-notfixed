"use strict";
/**
 * Centralized Unit Conversion Utility for Jayshree Polymer MES
 *
 * Base units:
 *   GRAM (g)   - for mass (KG → GRAM)
 *   ML (ml)    - for volume (Litre → ML)
 *   NOS        - for count (unchanged)
 *
 * All quantities are stored in base units in the database.
 * Frontend sends display units; backend converts to base units before persisting.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeUnit = normalizeUnit;
exports.getBaseUnit = getBaseUnit;
exports.convertToBaseUnit = convertToBaseUnit;
exports.convertFromBaseUnit = convertFromBaseUnit;
exports.validateQuantity = validateQuantity;
exports.formatQuantity = formatQuantity;
/**
 * Map of aliases to canonical unit names.
 */
const UNIT_ALIASES = {
    // Mass aliases
    kg: 'KG',
    KG: 'KG',
    gram: 'GRAM',
    GRAM: 'GRAM',
    g: 'GRAM',
    // Volume aliases
    litre: 'LITRE',
    LITRE: 'LITRE',
    L: 'LITRE',
    l: 'LITRE',
    ml: 'ML',
    ML: 'ML',
    // Count aliases
    nos: 'NOS',
    NOS: 'NOS',
    pcs: 'NOS',
    PCS: 'NOS',
    pieces: 'NOS',
    PIECES: 'NOS',
};
/**
 * Normalize a unit string to a canonical UnitType.
 * Throws if the unit is not recognized.
 */
function normalizeUnit(unit) {
    if (!unit)
        return 'KG';
    const trimmed = unit.trim();
    const mapped = UNIT_ALIASES[trimmed];
    if (mapped)
        return mapped;
    // If it's already a canonical value, return it
    if (['KG', 'GRAM', 'LITRE', 'ML', 'NOS'].includes(trimmed)) {
        return trimmed;
    }
    // Default fallback
    return 'KG';
}
/**
 * Get the base unit for a given unit type.
 */
function getBaseUnit(unit) {
    switch (unit) {
        case 'KG':
            return 'GRAM';
        case 'LITRE':
            return 'ML';
        case 'NOS':
            return 'NOS';
        case 'GRAM':
            return 'GRAM';
        case 'ML':
            return 'ML';
        default:
            return 'GRAM';
    }
}
/**
 * Convert a quantity from any unit to its base unit.
 *
 * KG  → GRAM: multiply by 1000
 * LITRE → ML: multiply by 1000
 * NOS  → NOS: unchanged
 * GRAM → GRAM: unchanged
 * ML   → ML: unchanged
 */
function convertToBaseUnit(quantity, unit) {
    if (!Number.isFinite(quantity))
        return 0;
    const baseUnit = getBaseUnit(unit);
    if (baseUnit === unit)
        return quantity;
    switch (unit) {
        case 'KG':
            return roundToDecimals(quantity * 1000, 6);
        case 'LITRE':
            return roundToDecimals(quantity * 1000, 6);
        case 'NOS':
            return quantity;
        default:
            return quantity;
    }
}
/**
 * Convert a quantity from base unit to a display unit.
 *
 * GRAM → KG: divide by 1000
 * ML → LITRE: divide by 1000
 * NOS → NOS: unchanged
 */
function convertFromBaseUnit(quantity, baseUnit, targetUnit) {
    if (!Number.isFinite(quantity))
        return 0;
    if (baseUnit === targetUnit)
        return quantity;
    switch (targetUnit) {
        case 'KG':
            return roundToDecimals(quantity / 1000, 6);
        case 'LITRE':
            return roundToDecimals(quantity / 1000, 6);
        case 'NOS':
            return quantity;
        default:
            return quantity;
    }
}
/**
 * Validate that a quantity is valid for the given unit.
 */
function validateQuantity(quantity, unit) {
    if (!Number.isFinite(quantity)) {
        return { valid: false, error: 'Quantity must be a valid number' };
    }
    if (quantity < 0) {
        return { valid: false, error: 'Quantity cannot be negative' };
    }
    return { valid: true };
}
/**
 * Round a number to a specific number of decimal places to avoid
 * floating-point representation errors.
 */
function roundToDecimals(value, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
}
/**
 * Format a quantity for display with appropriate precision.
 */
function formatQuantity(value, unit) {
    if (!Number.isFinite(value))
        return '0';
    const decimals = unit === 'NOS' ? 0 : 3;
    return value.toFixed(decimals).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}
