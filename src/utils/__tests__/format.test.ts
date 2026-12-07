import { formatCurrency, normalizeText, parseCurrency, toMoneyText } from "@/utils/format";

describe("formatação de valores", () => {
  test.each([
    [0, "R$ 0,00"],
    [45.5, "R$ 45,50"],
    [1250.5, "R$ 1.250,50"],
    [1234567.891, "R$ 1.234.567,89"],
  ])("formatCurrency(%p) = %s", (valor, esperado) => {
    expect(formatCurrency(valor)).toBe(esperado);
  });

  test.each([
    ["45", 45],
    ["45,5", 45.5],
    ["45.5", 45.5],
    ["1.250,50", 1250.5],
    ["R$ 89,90", 89.9],
    ["", 0],
    ["abc", 0],
  ])("parseCurrency(%p) = %p", (texto, esperado) => {
    expect(parseCurrency(texto)).toBe(esperado);
  });

  test("normalizeText ignora acento e maiúsculas", () => {
    expect(normalizeText("Máscara FACIAL Hidratação")).toBe("mascara facial hidratacao");
  });

  test("toMoneyText devolve o valor com vírgula e 2 casas", () => {
    expect(toMoneyText(45)).toBe("45,00");
    expect(toMoneyText(12.5)).toBe("12,50");
  });
});
