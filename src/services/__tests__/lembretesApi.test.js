import {
  cancelReminder, generateReminderMessage, getReminder, listMessageHistory, listReminders, sendReminder,
} from "@/services/lembretesApi";
import { mockApi } from "@/test-utils/mockApi";

let mock;
afterEach(() => mock?.restaurar());

describe("API de lembretes (jornada de mensagens com IA)", () => {
  test("lista os lembretes paginados da clínica", async () => {
    mock = mockApi([{ method: "GET", url: "/lembretes", data: { content: [{ id: 1 }] } }]);
    const r = await listReminders();
    expect(r.content).toHaveLength(1);
    expect(mock.chamadas[0].params).toEqual({ page: 0, size: 50, clinicaId: "default" });
  });

  test("busca um lembrete", async () => {
    mock = mockApi([{ method: "GET", url: "/lembretes/1", data: { id: 1 } }]);
    expect(await getReminder(1)).toEqual({ id: 1 });
  });

  test("gera a mensagem com a IA (sem enviar)", async () => {
    mock = mockApi([{ method: "POST", url: "/lembretes/1/gerar", data: { conteudo: "Olá, Maria!" } }]);
    expect((await generateReminderMessage(1)).conteudo).toBe("Olá, Maria!");
  });

  test("registra o envio pelo WhatsApp com o texto revisado", async () => {
    mock = mockApi([{ method: "POST", url: "/lembretes/1/enviar", data: { status: "ENVIADO", whatsappUrl: "https://wa.me/55?text=x" } }]);
    const r = await sendReminder(1, "Texto revisado");
    expect(r.whatsappUrl).toContain("wa.me");
    expect(mock.chamadas[0].params).toEqual({ canal: "WHATSAPP", clinicaId: "default" });
    expect(mock.chamadas[0].data).toEqual({ canal: "WHATSAPP", conteudo: "Texto revisado" });
  });

  test("cancela e lista o histórico", async () => {
    mock = mockApi([
      { method: "PATCH", url: "/lembretes/1/cancelar", data: { status: "CANCELADO" } },
      { method: "GET", url: "/lembretes/historico/mensagens", data: { content: [] } },
    ]);
    expect((await cancelReminder(1)).status).toBe("CANCELADO");
    await listMessageHistory(2, 10);
    expect(mock.chamadas[1].params).toEqual({ page: 2, size: 10, clinicaId: "default" });
  });

  test("erros viram mensagens amigáveis", async () => {
    mock = mockApi([{ method: "POST", url: "/lembretes/1/gerar", status: 503, data: { message: "OpenAI fora" } }]);
    await expect(generateReminderMessage(1)).rejects.toThrow("Erro no servidor. Tente novamente em instantes.");
  });
});
