// Integração da jornada de mensagens e lembretes com IA:
// tela → serviço lembretesApi → cliente HTTP real → back-end simulado → WhatsApp (Linking).
import { Linking } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Lembretes from "@/app/(autenticado)/lembretes";
import LembreteHorario from "@/app/(autenticado)/lembrete-horario";
import LembreteRetorno from "@/app/(autenticado)/lembrete-retorno";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { renderComProvedores } from "@/test-utils/render";

const pad = (n: number) => String(n).padStart(2, "0");
function diaLocal(deslocamentoDias: number, hora = "23:00") {
  const d = new Date();
  d.setDate(d.getDate() + deslocamentoDias);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${hora}:00`;
}

const lembretes = [
  { id: 1, clienteId: 10, tipo: "LEMBRETE_AGENDAMENTO", nomeCliente: "Maria Souza", telefoneCliente: "11987654321",
    procedimento: "Limpeza de pele", dataHora: diaLocal(0), status: "PENDENTE" },
  { id: 2, clienteId: 11, tipo: "LEMBRETE_AGENDAMENTO", nomeCliente: "Joana Lima", telefoneCliente: "",
    procedimento: "Peeling", dataHora: diaLocal(0), status: "PENDENTE" },
  { id: 3, clienteId: 12, tipo: "LEMBRETE_AGENDAMENTO", nomeCliente: "Carla Dias", telefoneCliente: "11911112222",
    procedimento: "Hidratação facial", dataHora: diaLocal(1), status: "PENDENTE" },
  { id: 4, clienteId: 13, tipo: "LEMBRETE_AGENDAMENTO", nomeCliente: "Cancelada", dataHora: diaLocal(0), status: "CANCELADO" },
  { id: 5, clienteId: 14, tipo: "RETORNO", nomeCliente: "Beatriz Alves", telefoneCliente: "11933334444",
    procedimento: "Microagulhamento", dataHora: diaLocal(-30), dataRetornoPrevisto: diaLocal(5).slice(0, 10),
    dataUltimoAtendimento: diaLocal(-30).slice(0, 10), status: "PENDENTE" },
];

const listar: Rota = { method: "GET", url: "/lembretes", data: { content: lembretes } };

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => mock?.restaurar());

describe("Tela de categorias de lembretes", () => {
  test("conta os lembretes ativos por categoria (ignora cancelados)", async () => {
    mock = mockApi([listar]);
    await renderComProvedores(<Lembretes />);
    expect(await screen.findByText("3 Ativos")).toBeOnTheScreen(); // horário: Maria, Joana, Carla
    expect(screen.getByText("1 Ativo")).toBeOnTheScreen(); // retorno: Beatriz
    await fireEvent.press(screen.getByText("Lembrete de Retorno"));
    expect(router.push).toHaveBeenCalledWith("/lembrete-retorno");
  });

  test("falha na API não quebra a tela", async () => {
    mock = mockApi([{ url: "/lembretes", status: 500 }]);
    await renderComProvedores(<Lembretes />);
    await waitFor(() => expect(screen.getAllByText("0 Ativos")).toHaveLength(2));
  });
});

describe("Lembrete de horário: gerar mensagem com IA e enviar pelo WhatsApp", () => {
  test("filtra por data e busca por nome", async () => {
    mock = mockApi([listar]);
    await renderComProvedores(<LembreteHorario />);
    expect(await screen.findByText("Maria Souza")).toBeOnTheScreen();
    expect(screen.queryByText("Carla Dias")).not.toBeOnTheScreen(); // é amanhã
    expect(screen.queryByText("Cancelada")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Amanhã"));
    expect(screen.getByText("Carla Dias")).toBeOnTheScreen();
    expect(screen.queryByText("Maria Souza")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Próximos 7 dias"));
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar cliente..."), "joana");
    expect(screen.getByText("Joana Lima")).toBeOnTheScreen();
    expect(screen.queryByText("Carla Dias")).not.toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar cliente..."), "ninguém");
    expect(screen.getByText("Nenhum lembrete encontrado")).toBeOnTheScreen();
  });

  test("abre o lembrete, a IA sugere o texto, a funcionária revisa e envia", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    mock = mockApi([
      listar,
      { method: "POST", url: "/lembretes/1/gerar", data: { conteudo: "Olá, Maria! Lembrando do seu horário hoje." } },
      { method: "POST", url: "/lembretes/1/enviar", data: { status: "ENVIADO", whatsappUrl: "https://wa.me/5511987654321?text=ok" } },
    ]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));

    const campo = await screen.findByDisplayValue("Olá, Maria! Lembrando do seu horário hoje.");
    expect(screen.getByText("Enviar lembrete de horário")).toBeOnTheScreen();
    await fireEvent.changeText(campo, "Olá, Maria! Te esperamos hoje. 💜");

    await fireEvent.press(screen.getByText("Enviar mensagem"));
    await waitFor(() => expect(abrir).toHaveBeenCalledWith("https://wa.me/5511987654321?text=ok"));

    const envio = mock.chamadas.find((c) => c.url === "/lembretes/1/enviar");
    expect(envio?.data).toEqual({ canal: "WHATSAPP", conteudo: "Olá, Maria! Te esperamos hoje. 💜" });
    // depois do envio a lista é recarregada e o modal fecha
    await waitFor(() => expect(screen.queryByText("Enviar lembrete de horário")).not.toBeOnTheScreen());
    expect(mock.chamadas.filter((c) => c.url === "/lembretes").length).toBeGreaterThanOrEqual(2);
  });

  test("“Gerar outra mensagem” pede uma nova versão à IA", async () => {
    let versao = 0;
    mock = mockApi([
      listar,
      { method: "POST", url: "/lembretes/1/gerar", reply: () => ({ data: { conteudo: `Versão ${++versao}` } }) },
    ]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));
    expect(await screen.findByDisplayValue("Versão 1")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Gerar outra mensagem"));
    expect(await screen.findByDisplayValue("Versão 2")).toBeOnTheScreen();
  });

  test("se a IA falhar, mostra uma mensagem padrão para revisão", async () => {
    mock = mockApi([listar, { method: "POST", url: "/lembretes/1/gerar", status: 503 }]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));
    expect(await screen.findByText(/Não foi possível gerar com a IA agora/)).toBeOnTheScreen();
    expect(screen.getByDisplayValue(/^Olá, Maria! Passando para lembrar do seu atendimento de Limpeza de pele/)).toBeOnTheScreen();
  });

  test("mensagem vazia não é enviada", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    mock = mockApi([listar, { method: "POST", url: "/lembretes/1/gerar", data: { conteudo: "Texto" } }]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));
    await fireEvent.changeText(await screen.findByDisplayValue("Texto"), "   ");
    await fireEvent.press(screen.getByText("Enviar mensagem"));
    expect(screen.getByText("Escreva ou gere uma mensagem antes de enviar.")).toBeOnTheScreen();
    expect(abrir).not.toHaveBeenCalled();
  });

  test("falha no envio mostra o erro do provedor e não abre o WhatsApp", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    mock = mockApi([
      listar,
      { method: "POST", url: "/lembretes/1/gerar", data: { conteudo: "Texto" } },
      { method: "POST", url: "/lembretes/1/enviar", data: { status: "FALHA", erroProvedor: "Telefone inválido" } },
    ]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));
    await screen.findByDisplayValue("Texto");
    await fireEvent.press(screen.getByText("Enviar mensagem"));
    expect(await screen.findByText("Telefone inválido")).toBeOnTheScreen();
    expect(abrir).not.toHaveBeenCalled();
  });

  test("cliente sem telefone não pode receber pelo WhatsApp", async () => {
    mock = mockApi([listar, { method: "POST", url: "/lembretes/2/gerar", data: { conteudo: "Oi, Joana" } }]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Joana Lima"));
    expect(await screen.findByText(/Cliente sem telefone cadastrado/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Enviar mensagem"));
    expect(mock.chamadas.some((c) => c.url === "/lembretes/2/enviar")).toBe(false);
  });

  test("Cancelar fecha o modal", async () => {
    mock = mockApi([listar, { method: "POST", url: "/lembretes/1/gerar", data: { conteudo: "Texto" } }]);
    await renderComProvedores(<LembreteHorario />);
    await fireEvent.press(await screen.findByText("Maria Souza"));
    await screen.findByDisplayValue("Texto");
    await fireEvent.press(screen.getByText("Cancelar"));
    await waitFor(() => expect(screen.queryByText("Enviar lembrete de horário")).not.toBeOnTheScreen());
  });
});

describe("Lembrete de retorno", () => {
  test("lista só retornos e abre com o histórico do atendimento", async () => {
    mock = mockApi([listar, { method: "POST", url: "/lembretes/5/gerar", data: { conteudo: "Olá, Beatriz! Que tal agendar seu retorno?" } }]);
    await renderComProvedores(<LembreteRetorno />);
    expect(await screen.findByText("Beatriz Alves")).toBeOnTheScreen();
    expect(screen.queryByText("Maria Souza")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Beatriz Alves"));
    expect(await screen.findByText("Enviar lembrete de retorno")).toBeOnTheScreen();
    expect(await screen.findByDisplayValue("Olá, Beatriz! Que tal agendar seu retorno?")).toBeOnTheScreen();
    expect(screen.getByText(/Retorno recomendado:/)).toBeOnTheScreen();
  });
});
