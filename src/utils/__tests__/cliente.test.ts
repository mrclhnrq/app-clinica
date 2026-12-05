import {
  cpfValido, dataBrParaIso, decodeHtml, emailValido, idade, iniciais, isoParaDataBr,
  maskCpf, maskData, maskTelefone, somenteDigitos, telefoneValido,
} from "@/utils/cliente";

describe("máscaras de cliente", () => {
  test("somenteDigitos remove tudo que não é número", () => {
    expect(somenteDigitos("(11) 9.8765-4321")).toBe("11987654321");
  });

  test.each([
    ["123", "123"],
    ["1234", "123.4"],
    ["1234567", "123.456.7"],
    ["12345678909", "123.456.789-09"],
    ["123456789091234", "123.456.789-09"], // corta no 11º dígito
  ])("maskCpf(%s) = %s", (entrada, esperado) => {
    expect(maskCpf(entrada)).toBe(esperado);
  });

  test.each([
    ["", ""],
    ["1", "(1"],
    ["11", "(11"],
    ["119", "(11) 9"],
    ["1133334444", "(11) 3333-4444"],
    ["11987654321", "(11) 98765-4321"],
  ])("maskTelefone(%s) = %s", (entrada, esperado) => {
    expect(maskTelefone(entrada)).toBe(esperado);
  });

  test("maskData monta DD/MM/AAAA enquanto digita", () => {
    expect(maskData("01")).toBe("01");
    expect(maskData("0102")).toBe("01/02");
    expect(maskData("01021995")).toBe("01/02/1995");
  });
});

describe("validações de cliente", () => {
  test("cpfValido aceita CPF com dígitos verificadores corretos", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
  });

  test.each(["529.982.247-24", "111.111.111-11", "123", ""])("cpfValido rejeita %p", (cpf) => {
    expect(cpfValido(cpf)).toBe(false);
  });

  test("emailValido", () => {
    expect(emailValido(" maria@clinica.com ")).toBe(true);
    expect(emailValido("maria@clinica")).toBe(false);
    expect(emailValido("maria clinica@x.com")).toBe(false);
  });

  test("telefoneValido aceita fixo (10) e celular (11)", () => {
    expect(telefoneValido("(11) 3333-4444")).toBe(true);
    expect(telefoneValido("(11) 98765-4321")).toBe(true);
    expect(telefoneValido("3333-4444")).toBe(false);
  });
});

describe("datas de cliente", () => {
  test("dataBrParaIso converte datas existentes", () => {
    expect(dataBrParaIso("29/02/2024")).toBe("2024-02-29");
  });

  test.each(["31/02/2024", "29/02/2023", "1/2/2024", "abc"])("dataBrParaIso(%p) é nulo", (texto) => {
    expect(dataBrParaIso(texto)).toBeNull();
  });

  test("isoParaDataBr", () => {
    expect(isoParaDataBr("1995-02-01")).toBe("01/02/1995");
    expect(isoParaDataBr("1995-02-01T10:00:00")).toBe("01/02/1995");
    expect(isoParaDataBr(null)).toBe("");
    expect(isoParaDataBr("1995")).toBe("");
  });

  test("idade considera se o aniversário já passou no ano", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 5, 15));
    expect(idade("2000-06-15")).toBe(26);
    expect(idade("2000-06-16")).toBe(25);
    expect(idade("2000-07-01")).toBe(25);
    jest.useRealTimers();
  });
});

describe("textos de cliente", () => {
  test("iniciais usa primeiro e último nome", () => {
    expect(iniciais("Maria Silva Santos")).toBe("MS");
    expect(iniciais("  ana  ")).toBe("A");
    expect(iniciais("   ")).toBe("?");
  });

  test("decodeHtml desfaz o escape feito pelo back-end", () => {
    expect(decodeHtml("Ana &amp; Bia &lt;VIP&gt; &quot;top&quot; d&#x27;Ávila")).toBe("Ana & Bia <VIP> \"top\" d'Ávila");
  });
});
