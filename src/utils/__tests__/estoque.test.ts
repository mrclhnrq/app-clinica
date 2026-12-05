import { ESTOQUE_BAIXO_LIMITE, formatUnidades, nivelEstoque } from "@/utils/estoque";

describe("nível de estoque", () => {
  test.each([
    [-1, "zerado"],
    [0, "zerado"],
    [1, "baixo"],
    [ESTOQUE_BAIXO_LIMITE, "baixo"],
    [ESTOQUE_BAIXO_LIMITE + 1, "ok"],
  ])("quantidade %p = %s", (quantidade, nivel) => {
    expect(nivelEstoque(quantidade)).toBe(nivel);
  });

  test("formatUnidades usa singular e plural", () => {
    expect(formatUnidades(1)).toBe("1 unidade");
    expect(formatUnidades(0)).toBe("0 unidades");
    expect(formatUnidades(12)).toBe("12 unidades");
  });
});
