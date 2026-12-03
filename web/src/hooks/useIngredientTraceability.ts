import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export interface TraceabilityBag {
  qrId: string;
  bagNo: number;
  state: string;
  scannedAtProduction: string | null;
  consumedAt: string | null;
}

export interface TraceabilityGrn {
  inwardId: number;
  grnNumber: string | null;
  grnDate: string | null;
  inwardBatchNumber: string | null;
  supplierName: string;
  materialName: string;
  inwardQuantity: number;
  unit: string;
  bagWeight: number | null;
  mfgDate: string | null;
  expDate: string | null;
  allocatedQuantity: number;
  used: boolean;
  bags: TraceabilityBag[];
}

export interface IngredientTraceability {
  execution: {
    id: number;
    executionCode: string;
    status: string;
    mode: string;
    recipeCode: string;
    recipeName: string;
    recipeVersion: number;
    workflow: string | null;
    totalBatches: number;
    completedBatches: number;
    productionBatchNumber: string | null;
    operatorName: string | null;
    createdAt: string;
  };
  batch: {
    id: number;
    batchNumber: number;
    status: string;
    startedAt: string | null;
    completedAt: string | null;
    masterBatchQr: string | null;
    masterBatchCreatedAt: string | null;
    finalBatchQr: string | null;
    finalBatchCreatedAt: string | null;
    mixingCompletedAt: string | null;
  };
  ingredient: {
    id: number;
    ingredientCode: string;
    ingredientName: string;
    ingredientType: string;
    materialName: string;
    qrId: string;
    stepSequence: number;
    stepType: string;
    batchType: string;
    expectedQuantity: number;
    actualQuantity: number | null;
    tolerance: number;
    unit: string;
    status: string;
    kneaderScanned: boolean;
    mixingScanned: boolean;
    weighedAt: string | null;
    completedAt: string | null;
  };
  bin: {
    binNumber: string;
    currentQuantity: number;
    unit: string;
  } | null;
  inward: {
    materialName: string;
    requiredQuantity: number;
    allocatedQuantity: number;
    unallocatedQuantity: number;
    unit: string;
    grnCount: number;
    grns: TraceabilityGrn[];
  };
}

export function useIngredientTraceability(
  executionId: number,
  ingredientId: number | null
) {
  return useQuery<IngredientTraceability>({
    queryKey: ['ingredient-traceability', executionId, ingredientId],
    queryFn: async () => {
      const response = await api.get(
        `/executions/${executionId}/ingredients/${ingredientId}/traceability`
      );
      return response.data;
    },
    enabled: !!executionId && !!ingredientId,
    staleTime: 60_000,
    retry: false,
  });
}
