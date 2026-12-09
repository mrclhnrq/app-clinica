// limite fixo por enquanto; no próximo passo vira "estoque mínimo" de cada produto
export const ESTOQUE_BAIXO_LIMITE = 5;
export const ESTOQUE_MEDIO_LIMITE = 10;

export type NivelEstoque = "baixo" | "medio" | "alto";

export function nivelEstoque(quantidade: number): NivelEstoque {
  if (quantidade <= ESTOQUE_BAIXO_LIMITE) return "baixo";
  if (quantidade <= ESTOQUE_MEDIO_LIMITE) return "medio";
  return "alto";
}

export function formatUnidades(quantidade: number): string {
  return `${quantidade} ${quantidade === 1 ? "unidade" : "unidades"}`;
}
