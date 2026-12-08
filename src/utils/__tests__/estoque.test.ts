import { ESTOQUE_BAIXO_LIMITE, ESTOQUE_MEDIO_LIMITE, formatUnidades, nivelEstoque } from "@/utils/estoque";

describe("nível de estoque", () => {
  test.each([
    [-1, "baixo"],
    [0, "baixo"],
    [1, "baixo"],
    [ESTOQUE_BAIXO_LIMITE, "baixo"],
    [ESTOQUE_BAIXO_LIMITE + 1, "medio"],
    [ESTOQUE_MEDIO_LIMITE, "medio"],
    [ESTOQUE_MEDIO_LIMITE + 1, "alto"],
  ])("quantidade %p = %s", (quantidade, nivel) => {
    expect(nivelEstoque(quantidade)).toBe(nivel);
  });

  test("formatUnidades usa singular e plural", () => {
    expect(formatUnidades(1)).toBe("1 unidade");
    expect(formatUnidades(0)).toBe("0 unidades");
    expect(formatUnidades(12)).toBe("12 unidades");
  });
});
