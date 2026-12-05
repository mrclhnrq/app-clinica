import {
  employeeCpf, employeePayload, employeeRequest, ensureUniqueEmployee, validCpf, type Employee, type EmployeeFormValues,
} from "@/services/funcionarios";
import { mockApi } from "@/test-utils/mockApi";

const valores = (mudancas: Partial<EmployeeFormValues> = {}): EmployeeFormValues => ({
  nome: "  Ana Paula  ",
  cpf: "529.982.247-25",
  telefone: "(11) 98765-4321",
  email: " ana@clinica.com ",
  descricao: "Esteticista",
  senha: "Senha@123",
  confirmarSenha: "Senha@123",
  ...mudancas,
});

describe("validCpf (funcionários)", () => {
  test("aceita com e sem máscara", () => {
    expect(validCpf("529.982.247-25")).toBe(true);
    expect(validCpf("52998224725")).toBe(true);
  });
  test.each(["529.982.247-24", "000.000.000-00", "529982247", "529.98224725"])("rejeita %p", (cpf) => {
    expect(validCpf(cpf)).toBe(false);
  });
});

describe("employeePayload", () => {
  test("limpa os campos e inclui a senha no cadastro", () => {
    expect(employeePayload(valores(), false)).toEqual({
      nome: "Ana Paula", email: "ana@clinica.com", telefone: "(11) 98765-4321", descricao: "Esteticista",
      cpf: "52998224725", senha: "Senha@123",
    });
  });

  test("na edição, senha em branco não é enviada", () => {
    const payload = employeePayload(valores({ senha: "", confirmarSenha: "" }), true);
    expect(payload).not.toHaveProperty("senha");
  });

  test.each<[Partial<EmployeeFormValues>, RegExp]>([
    [{ nome: "Al" }, /Nome deve ter entre 3 e 150/],
    [{ cpf: "123" }, /CPF válido/],
    [{ email: "ana@" }, /e-mail válido/],
    [{ telefone: "1234" }, /telefone válido/],
    [{ telefone: "abc-defgh" }, /telefone válido/],
    [{ descricao: "  " }, /Descrição é obrigatória/],
    [{ senha: "fraca", confirmarSenha: "fraca" }, /Senha deve ter de 8 a 20/],
    [{ confirmarSenha: "Outra@123" }, /confirmação da senha/],
  ])("valida %p", (mudanca, erro) => {
    expect(() => employeePayload(valores(mudanca), false)).toThrow(erro);
  });
});

describe("ensureUniqueEmployee", () => {
  const existentes: Employee[] = [
    { idFuncionario: 1, nome: "Bia", CPF: "529.982.247-25", telefone: "", email: "BIA@clinica.com", descricao: "" },
  ];
  const payload = { nome: "X", cpf: "11144477735", telefone: "", email: "x@x.com", descricao: "" };

  test("bloqueia e-mail ou CPF repetido", () => {
    expect(() => ensureUniqueEmployee({ ...payload, email: "bia@clinica.com" }, existentes)).toThrow(/Já existe/);
    expect(() => ensureUniqueEmployee({ ...payload, cpf: "52998224725" }, existentes)).toThrow(/Já existe/);
  });

  test("permite salvar o próprio registro na edição", () => {
    expect(() => ensureUniqueEmployee({ ...payload, cpf: "52998224725" }, existentes, 1)).not.toThrow();
  });

  test("employeeCpf aceita CPF ou cpf no DTO", () => {
    expect(employeeCpf(existentes[0])).toBe("529.982.247-25");
    expect(employeeCpf({ ...existentes[0], CPF: undefined as unknown as string, cpf: "1" } as Employee)).toBe("1");
  });
});

describe("employeeRequest", () => {
  let mock: ReturnType<typeof mockApi>;
  afterEach(() => mock.restaurar());

  test("faz a chamada em /funcionarios", async () => {
    mock = mockApi([{ method: "GET", url: "/funcionarios", data: [{ idFuncionario: 1 }] }]);
    expect(await employeeRequest<Employee[]>()).toHaveLength(1);
  });

  test.each([
    [403, /Apenas administradores/],
    [404, /Funcionário não encontrado/],
    [409, /Já existe um funcionário/],
  ])("status %p vira mensagem específica", async (status, mensagem) => {
    mock = mockApi([{ url: "/funcionarios/9", status }]);
    await expect(employeeRequest("/9", "DELETE")).rejects.toThrow(mensagem);
  });
});
