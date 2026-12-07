import { isReturnReminder, mapReminder, parseLocalDate } from "./reminderMapper";

describe("parseLocalDate", () => {
  test("lê a data como horário local (sem voltar um dia no Brasil)", () => {
    const d = parseLocalDate("2026-10-30");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 9, 30]);
  });

  test("lê data e hora", () => {
    const d = parseLocalDate("2026-10-30T14:05:00");
    expect([d.getHours(), d.getMinutes()]).toEqual([14, 5]);
  });

  test("valores inválidos viram null", () => {
    expect(parseLocalDate(null)).toBeNull();
    expect(parseLocalDate("30/10/2026")).toBeNull();
  });
});

describe("mapReminder", () => {
  const base = {
    id: 7,
    clienteId: 3,
    nomeCliente: "Maria Silva Santos",
    telefoneCliente: "5511987654321",
    procedimento: "Limpeza de pele",
    dataHora: "2026-10-30T14:00:00",
    status: "PENDENTE",
  };

  test("lembrete de horário", () => {
    const r = mapReminder({ ...base, tipo: "LEMBRETE_AGENDAMENTO" });
    expect(r).toMatchObject({
      id: "7",
      backendId: 7,
      initials: "MS",
      name: "Maria Silva Santos",
      phone: "(11) 98765-4321",
      hasPhone: true,
      service: "Limpeza de pele",
      appointmentDate: "30 Out 2026",
      appointmentTime: "14:00",
      returnDate: undefined,
      kind: "horario",
    });
  });

  test("lembrete de retorno com atendimento anterior", () => {
    const r = mapReminder({
      ...base, tipo: "RETORNO", dataRetornoPrevisto: "2026-11-20", dataUltimoAtendimento: "2026-10-20", procedimento: null,
    });
    expect(r.kind).toBe("retorno");
    expect(r.returnDate).toBe("20 Nov 2026");
    expect(r.historyDate).toBe("20 Out 2026");
    expect(r.service).toBe("Procedimento não informado");
    expect(isReturnReminder({ tipo: "RETORNO" })).toBe(true);
  });

  test("dados ausentes recebem textos padrão", () => {
    const r = mapReminder({ id: 1, clienteId: 9, tipo: "OUTRO", dataHora: "2026-10-30" });
    expect(r.name).toBe("Cliente #9");
    expect(r.initials).toBe("P");
    expect(r.phone).toBe("Telefone não cadastrado");
    expect(r.hasPhone).toBe(false);
    expect(r.appointmentTime).toBe("--:--");
    expect(r.service).toBe("Atendimento agendado");
    expect(r.historyNotes).toBe("Sem observações registradas.");
    expect(r.kind).toBe("outro");
  });

  test("telefone fixo e data inválida", () => {
    const r = mapReminder({ ...base, tipo: "LEMBRETE_AGENDAMENTO", telefoneCliente: "1133334444", dataHora: null });
    expect(r.phone).toBe("(11) 3333-4444");
    expect(r.appointmentDate).toBe("Data não informada");
  });
});
