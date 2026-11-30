"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPlcPayload = buildPlcPayload;
function buildPlcPayload(executionIngredient, isFirstScan) {
    const batch = executionIngredient.executionBatch;
    const execution = batch.execution;
    const recipe = execution.recipe;
    const allIngredients = batch.ingredients.sort((a, b) => a.plcIngredientIndex - b.plcIngredientIndex);
    const bin = executionIngredient.ingredient.bins?.[0];
    if (!bin) {
        throw new Error(`No bin assigned for ingredient ${executionIngredient.ingredientName}`);
    }
    const binNumber = bin.binNumber;
    const plcBinNumber = Number(bin.binNumber.replace(/[^\d]/g, ''));
    function getWeighingMachine(binNumber) {
        if (binNumber >= 1 && binNumber <= 28)
            return 1;
        if (binNumber >= 29 && binNumber <= 31)
            return 2;
        if (binNumber >= 32 && binNumber <= 34)
            return 3;
        if (binNumber >= 35)
            return 4;
        throw new Error(`Invalid bin number ${binNumber}`);
    }
    return {
        firstScan: isFirstScan,
        recipe: isFirstScan
            ? {
                recipeName: execution.recipeName,
                ingredientCount: allIngredients.length,
                ingredients: allIngredients.map((item) => ({
                    ingredientNumber: item.plcIngredientIndex,
                    ingredientName: item.ingredientName,
                    quantity: item.expectedQuantity,
                    tolerance: item.tolerance,
                })),
            }
            : null,
        currentIngredient: {
            qrId: executionIngredient.qrId,
            ingredientNumber: executionIngredient.plcIngredientIndex,
            ingredientCode: executionIngredient.ingredientCode,
            quantity: executionIngredient.expectedQuantity,
            tolerance: executionIngredient.tolerance,
            binNumber: plcBinNumber,
            weighingMachine: getWeighingMachine(plcBinNumber),
        },
    };
}
