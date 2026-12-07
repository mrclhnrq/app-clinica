import { avaliarSenha, SENHA_MAX } from "@/utils/senha";

describe("política de senha", () => {
  test("senha vazia tem nível 0", () => {
    const r = avaliarSenha("");
    expect(r.nivel).toBe(0);
    expect(r.valida).toBe(false);
    expect(r.rotulo).toBe("");
  });

  test.each([
    ["abc", 1, "Fraca"],
    ["abcdefgh", 1, "Fraca"], // tamanho + minúscula = 2 regras
    ["Abcdefgh", 2, "Média"], // 3 regras
    ["Abcdefg1", 3, "Boa"], // 4 regras
    ["Abcdef1!", 4, "Forte"],
  ])("%p → nível %p (%s)", (senha, nivel, rotulo) => {
    const r = avaliarSenha(senha);
    expect(r.nivel).toBe(nivel);
    expect(r.rotulo).toBe(rotulo);
  });

  test("senha acima do máximo não é válida mesmo cumprindo as regras", () => {
    const longa = "Aa1!" + "x".repeat(SENHA_MAX);
    expect(avaliarSenha(longa).valida).toBe(false);
  });

  test("informa quais regras foram atendidas", () => {
    const { regras } = avaliarSenha("abc1");
    const ok = Object.fromEntries(regras.map((r) => [r.id, r.ok]));
    expect(ok).toEqual({ tamanho: false, maiuscula: false, minuscula: true, numero: true, especial: false });
  });
});
