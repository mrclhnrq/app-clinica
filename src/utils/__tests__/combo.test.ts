import { aplicarDesconto, aplicarSelecao, calcularTotal, formatPercentual, rotuloItem } from "@/utils/combo";
import type { ItemCombo } from "@/types/combo";

const item = (id: string, valorVenda: number, ativo = true): ItemCombo => ({ id, nome: `Item ${id}`, valorVenda, ativo });

describe("regras de combo", () => {
  test("calcularTotal soma o valor de venda dos itens", () => {
    expect(calcularTotal([item("1", 150), item("2", 89.9)])).toBeCloseTo(239.9);
    expect(calcularTotal([])).toBe(0);
  });

  test("aplicarDesconto arredonda em 2 casas", () => {
    expect(aplicarDesconto(447.06, 15)).toBe(380);
    expect(aplicarDesconto(100, 0)).toBe(100);
    expect(aplicarDesconto(100, 100)).toBe(0);
  });

  test("formatPercentual", () => {
    expect(formatPercentual(15)).toBe("15%");
    expect(formatPercentual(12.5)).toBe("12,5%");
  });

  test("rotuloItem marca itens inativos", () => {
    expect(rotuloItem(item("1", 10))).toBe("Item 1");
    expect(rotuloItem(item("1", 10, false))).toBe("Item 1 (inativo)");
  });

  test("aplicarSelecao mantém itens inativos que já estavam no combo", () => {
    const inativo = item("9", 50, false);
    const disponiveis = [item("1", 10), item("2", 20), item("3", 30)];
    const resultado = aplicarSelecao([inativo, item("1", 10)], ["2", "3"], disponiveis);
    expect(resultado.map((i) => i.id)).toEqual(["9", "2", "3"]);
  });
});
