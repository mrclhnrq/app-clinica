// Integração da importação de nota fiscal: captura da foto, envio, acompanhamento e revisão dos itens.
// A câmera/galeria e o envio para o servidor são simulados; as regras de negócio das telas são reais.
import { AppState, Linking } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import CapturaNota from "@/app/(autenticado)/notas/captura";
import ProcessoNota from "@/app/(autenticado)/notas/[id]";
import { RevisaoNota } from "@/components/notas/RevisaoNota";
import { descartarImagemTemporaria, ErroImagemNota, selecionarImagem, type ImagemNota } from "@/services/notaFiscalImagem";
import { confirmar, consultar, descartar, enviarImagem, ErroNotaFiscal, listarProdutos } from "@/services/notaFiscalService";
import { mockApi } from "@/test-utils/mockApi";
import { instalarStorage, removerStorage, renderTela, sessaoLogada } from "@/test-utils/telas";
import type { Item, NotaResposta, ResumoConfirmacao } from "@/types/notaFiscal";

jest.mock("@/services/notaFiscalImagem", () => ({
  ...jest.requireActual("@/services/notaFiscalImagem"),
  selecionarImagem: jest.fn(),
  descartarImagemTemporaria: jest.fn(),
}));
jest.mock("@/services/notaFiscalService", () => ({
  ...jest.requireActual("@/services/notaFiscalService"),
  enviarImagem: jest.fn(),
  consultar: jest.fn(),
  confirmar: jest.fn(),
  descartar: jest.fn(),
  listarProdutos: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({
  getCameraPermissionsAsync: jest.fn(),
  getMediaLibraryPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const m = {
  selecionar: selecionarImagem as jest.Mock,
  descartarImagem: descartarImagemTemporaria as jest.Mock,
  enviar: enviarImagem as jest.Mock,
  consultar: consultar as jest.Mock,
  confirmar: confirmar as jest.Mock,
  descartar: descartar as jest.Mock,
  produtos: listarProdutos as jest.Mock,
};

const imagem = (n = 1): ImagemNota => ({
  uri: `file:///cache/nota-${n}.jpg`, origemUri: "file:///fotos/original.jpg", name: "nota-fiscal.jpg", type: "image/jpeg", width: 800, height: 1200,
});

const itensRevisao: Item[] = [
  { itemId: 101, textoOriginal: "PROTETOR SOLAR FPS50", quantidade: 5, valorUnitario: 25, valorTotal: 125,
    produtoSugerido: { id: 17, nome: "Protetor solar" }, confianca: "ALTA", status: "VALIDO", motivoRejeicao: null },
  { itemId: 102, textoOriginal: "CREME HIDRAT 200ML", quantidade: 2, valorUnitario: 40, valorTotal: 80,
    produtoSugerido: { id: 18, nome: "Creme hidratante" }, confianca: "MEDIA", status: "VALIDO", motivoRejeicao: null },
  { itemId: 103, textoOriginal: "SERUM VIT C", quantidade: 3, valorUnitario: 59.9, valorTotal: 179.7,
    produtoSugerido: null, confianca: null, status: "VALIDO", motivoRejeicao: null },
  { itemId: 104, textoOriginal: "FRETE", quantidade: null, valorUnitario: null, valorTotal: 15,
    produtoSugerido: null, confianca: null, status: "INVALIDO", motivoRejeicao: { codigo: "DADOS_INVALIDOS", texto: "Dados inválidos" } },
];

const notaEmRevisao = (itens: Item[] = itensRevisao): NotaResposta => ({
  notaId: 42, status: "EM_REVISAO", fornecedor: { cnpj: "12.345.678/0001-90", razaoSocial: "Distribuidora Bela" },
  dataEmissao: "2026-12-01", totalNota: 399.7, chaveAcesso: null, avisos: ["TOTAL_DIVERGENTE"], itens,
  codigoFalha: null, resumoConfirmacao: null,
});

const resumo: ResumoConfirmacao = {
  notaId: 42, status: "CONFIRMADA",
  itensConfirmados: [
    { itemId: 101, produtoId: 17, quantidade: 5, custoUnitario: 25 },
    { itemId: 102, produtoId: 18, quantidade: 2, custoUnitario: 40 },
    { itemId: 103, produtoId: 30, quantidade: 3, custoUnitario: 59.9 },
  ],
  itensRejeitados: [{ itemId: 104, motivo: "DADOS_INVALIDOS" }],
  produtosAfetados: [],
};
const notaConfirmada = (r: ResumoConfirmacao = resumo): NotaResposta => ({ ...notaEmRevisao(), status: "CONFIRMADA", resumoConfirmacao: r });

const catalogo = [{ id: 17, nome: "Protetor solar" }, { id: 18, nome: "Creme hidratante" }];

let mock: ReturnType<typeof mockApi> | undefined;
beforeEach(() => {
  Object.values(m).forEach((fn) => fn.mockReset());
  (AppState as unknown as { currentState: string }).currentState = "active";
  m.produtos.mockResolvedValue(catalogo);
});
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});

describe("Captura da nota", () => {
  test("escolhe da galeria, envia e abre a nota aceita", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockResolvedValueOnce({ notaId: 42, status: "PROCESSANDO" });
    await renderTela(<CapturaNota />, { cadastros: false });
    expect(await screen.findByText("Importar nota fiscal")).toBeOnTheScreen();
    expect(screen.getByText("Enviar imagem")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Galeria"));
    expect(await screen.findByLabelText("Prévia da nota selecionada")).toBeOnTheScreen();
    expect(m.selecionar).toHaveBeenCalledWith("galeria");

    await fireEvent.press(screen.getByText("Enviar imagem"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notas/42"));
    expect(m.descartarImagem).toHaveBeenCalled(); // a cópia temporária é apagada depois do envio
    expect(screen.getByText(/Nota #42 aceita pelo servidor/)).toBeOnTheScreen();
  });

  test("trocar a foto apaga a anterior; cancelar a câmera não muda nada", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem(1)).mockResolvedValueOnce(null).mockResolvedValueOnce(imagem(2));
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Câmera"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Câmera"));
    await waitFor(() => expect(m.selecionar).toHaveBeenCalledTimes(2));
    expect(m.descartarImagem).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Galeria"));
    await waitFor(() => expect(m.descartarImagem).toHaveBeenCalledWith(imagem(1)));
  });

  test.each([
    [new ErroNotaFiscal("HTTP", 422), "Não foi possível ler a imagem. Escolha outra foto nítida da nota antes de enviar novamente.", false],
    [new ErroNotaFiscal("HTTP", 413), "Imagem grande demais. Escolha outra foto menor antes de enviar novamente.", false],
    [new ErroNotaFiscal("HTTP", 429), "Limite de envios atingido. Aguarde antes de tentar novamente.", false],
    [new ErroNotaFiscal("HTTP", 401), "Sessão expirada. Entre novamente.", false],
    [new ErroNotaFiscal("REDE"), "Não foi possível confirmar a resposta. Consulte o estado antes de repetir a ação.", true],
    [new Error("qualquer"), "Não foi possível confirmar a resposta. Consulte a nota antes de tentar novamente.", true],
  ])("erro no envio (%s) mostra a orientação certa", async (erro, mensagem, incerto) => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockRejectedValueOnce(erro);
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    expect(await screen.findByText(mensagem)).toBeOnTheScreen();
    expect(screen.queryByText(/A resposta do envio não foi confirmada/) !== null).toBe(incerto);
    expect(router.replace).not.toHaveBeenCalled();
  });

  test("nota duplicada abre a nota que já existe", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 409, "DUPLICADA", 7));
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notas/7"));
  });

  test("resposta inesperada do servidor deixa o envio como incerto", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockResolvedValueOnce({ notaId: 0, status: "OUTRO" });
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    expect(await screen.findByText("Resposta inesperada do servidor. Consulte a nota antes de enviar novamente.")).toBeOnTheScreen();
    expect(screen.getByText(/A resposta do envio não foi confirmada/)).toBeOnTheScreen();
  });

  test("falha ao apagar a cópia exige limpar antes de abrir a nota", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockResolvedValueOnce({ notaId: 42, status: "PROCESSANDO" });
    m.descartarImagem.mockImplementationOnce(() => { throw new Error("disco cheio"); })
      .mockImplementationOnce(() => { throw new Error("disco cheio"); });
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    expect(await screen.findByText("Não foi possível apagar a cópia temporária. Tente limpar novamente.")).toBeOnTheScreen();
    expect(screen.getByText(/Uma cópia temporária não foi apagada/)).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Tentar apagar cópia temporária")); // falha de novo
    expect(await screen.findByText(/Tente novamente antes de selecionar outra foto/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Continuar ciente da cópia não apagada"));
    expect(screen.getByText("Continuar sem apagar a cópia?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar apagar")); // fecha o aviso
    await fireEvent.press(screen.getByText("Tentar apagar cópia temporária")); // agora apaga
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notas/42"));
  });

  test("pode continuar ciente da cópia não apagada", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockResolvedValueOnce({ notaId: 42, status: "PROCESSANDO" });
    m.descartarImagem.mockImplementation(() => { throw new Error("disco cheio"); });
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    await fireEvent.press(await screen.findByText("Continuar ciente da cópia não apagada"));
    await fireEvent.press(screen.getByText("Continuar mesmo assim"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/notas/42"));
    m.descartarImagem.mockReset();
  });

  test("se a navegação falhar, oferece abrir a nota sem reenviar", async () => {
    sessaoLogada();
    m.selecionar.mockResolvedValueOnce(imagem());
    m.enviar.mockResolvedValueOnce({ notaId: 42, status: "PROCESSANDO" });
    (router.replace as jest.Mock).mockImplementationOnce(() => { throw new Error("navegação indisponível"); });
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    await screen.findByLabelText("Prévia da nota selecionada");
    await fireEvent.press(screen.getByText("Enviar imagem"));
    expect(await screen.findByText(/Não foi possível abrir a nota aceita/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Abrir nota #42"));
    expect(router.replace).toHaveBeenCalledTimes(2);
    expect(m.enviar).toHaveBeenCalledTimes(1);
  });

  test("permissão de câmera bloqueada leva aos ajustes do aparelho", async () => {
    sessaoLogada();
    m.selecionar.mockRejectedValue(new ErroImagemNota("PERMISSAO"));
    (ImagePicker.getCameraPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain: false });
    const ajustes = jest.spyOn(Linking, "openSettings").mockRejectedValueOnce(new Error("sem ajustes")).mockResolvedValueOnce(undefined);
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Câmera"));
    expect(await screen.findByText(/Permissão de câmera negada. Habilite-a nos ajustes/)).toBeOnTheScreen();
    expect(screen.getAllByText("Permissão de acesso à imagem negada.").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText("Abrir ajustes do aplicativo"));
    expect(await screen.findByText(/Não foi possível abrir os ajustes/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Abrir ajustes do aplicativo"));
    expect(ajustes).toHaveBeenCalledTimes(2);
    m.selecionar.mockReset();
  });

  test("permissão de fotos negada (pode pedir de novo) e falha ao consultar a permissão", async () => {
    sessaoLogada();
    m.selecionar.mockRejectedValue(new ErroImagemNota("PERMISSAO"));
    (ImagePicker.getMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false, canAskAgain: true })
      .mockRejectedValueOnce(new Error("indisponível"));
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    expect(await screen.findByText(/Permissão de fotos negada. Permita o acesso quando solicitado/)).toBeOnTheScreen();
    expect(screen.queryByText("Abrir ajustes do aplicativo")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Galeria"));
    await waitFor(() => expect(ImagePicker.getMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(2));
    m.selecionar.mockReset();
  });

  test("erro genérico ao escolher a foto vira aviso", async () => {
    sessaoLogada();
    m.selecionar.mockRejectedValueOnce("falhou");
    await renderTela(<CapturaNota />, { cadastros: false });
    await fireEvent.press(await screen.findByText("Galeria"));
    expect(await screen.findByText("Não foi possível selecionar a imagem.")).toBeOnTheScreen();
  });

  test("sem sessão não mostra a captura", async () => {
    instalarStorage();
    await renderTela(<CapturaNota />, { cadastros: false });
    expect(screen.queryByText("Importar nota fiscal")).not.toBeOnTheScreen();
  });
});

describe("Andamento da nota", () => {
  const parametros = useLocalSearchParams as jest.Mock;
  const rotasProdutos = (falhar = false) => [
    { method: "GET", url: "/servico-produto", status: falhar ? 500 : 200, data: [] },
    { method: "GET", url: "/cliente", data: [] }, { method: "GET", url: "/combo", data: [] },
  ];

  test("ID inválido mostra aviso", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "abc" });
    mock = mockApi(rotasProdutos());
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText("ID inválido. Volte e informe o ID da nota.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("falha na leitura mostra o motivo", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "42" });
    mock = mockApi(rotasProdutos());
    m.consultar.mockResolvedValueOnce({ ...notaEmRevisao(), status: "FALHA", codigoFalha: "IMAGEM_ILEGIVEL" });
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText("Estado: Falha na leitura da nota")).toBeOnTheScreen();
    expect(screen.getByText(/Nenhum estoque foi alterado nesta tela./)).toBeOnTheScreen();
  });

  test("nota descartada e nota ainda processando", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "42" });
    mock = mockApi(rotasProdutos());
    m.consultar.mockResolvedValueOnce({ ...notaEmRevisao(), status: "PROCESSANDO" });
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText(/Aguardando processamento/)).toBeOnTheScreen();
    expect(screen.getByText("Estado: Processando")).toBeOnTheScreen();
    // app em segundo plano suspende a consulta; ao voltar consulta de novo
    const listener = (AppState.addEventListener as jest.Mock).mock.calls.at(-1)[1];
    m.consultar.mockResolvedValueOnce({ ...notaEmRevisao(), status: "DESCARTADA" });
    listener("background");
    listener("active");
    expect(await screen.findByText("Estado: Descartada")).toBeOnTheScreen();
  });

  test("erro ao consultar permite consultar novamente", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "42" });
    mock = mockApi(rotasProdutos());
    m.consultar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 429)).mockResolvedValueOnce({ ...notaEmRevisao(), status: "DESCARTADA" });
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText("Limite de consultas atingido. Aguarde para consultar novamente.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Consultar novamente"));
    expect(await screen.findByText("Estado: Descartada")).toBeOnTheScreen();
  });

  test("nota confirmada atualiza o catálogo; se falhar, permite tentar de novo", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "42" });
    let tentativas = 0;
    mock = mockApi([{ method: "GET", url: "/servico-produto", reply: () => (++tentativas === 3 ? { status: 500 } : { data: [] }) }, // 1ª e 2ª: serviços e produtos ao montar
      ...rotasProdutos().slice(1)]);
    m.consultar.mockResolvedValueOnce(notaConfirmada({ ...resumo, itensConfirmados: [] }));
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText("Confirmada no servidor")).toBeOnTheScreen();
    expect(screen.getByText("Todos os itens foram rejeitados. Nenhum item foi acrescido ao estoque.")).toBeOnTheScreen();
    expect(screen.getByText("Item #104: Dados inválidos.")).toBeOnTheScreen();
    expect(await screen.findByText(/não foi possível atualizar o catálogo/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Atualizar catálogo"));
    expect(await screen.findByText("Catálogo atualizado após confirmação.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Ver produtos"));
    expect(router.push).toHaveBeenCalledWith("/(autenticado)/produtos");
  });

  test("revisão completa pela tela: decide cada item e confirma no servidor", async () => {
    sessaoLogada();
    parametros.mockReturnValue({ id: "42" });
    mock = mockApi(rotasProdutos());
    m.consultar.mockResolvedValueOnce(notaEmRevisao());
    m.confirmar.mockResolvedValueOnce(resumo);
    await renderTela(<ProcessoNota />);
    expect(await screen.findByText("Estado: Aguardando revisão dos itens")).toBeOnTheScreen();
    expect(screen.getByText("Revisão manual — nota #42")).toBeOnTheScreen();
    expect(screen.getByText(/Distribuidora Bela/)).toBeOnTheScreen();
    expect(screen.getByText(/Total: R\$ 399,70/)).toBeOnTheScreen();
    await screen.findByText(/Vai somar ao produto “Protetor solar”/);

    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    expect(screen.getByText("Escolha uma ação para o item 102.")).toBeOnTheScreen();

    expect(screen.getByText("É o mesmo produto: Creme hidratante?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Sim, somar"));
    expect(screen.getByText(/Vai somar ao produto “Creme hidratante” · \+2 un/)).toBeOnTheScreen();
    expect(screen.getByText(/Vai cadastrar o produto “SERUM VIT C”/)).toBeOnTheScreen();
    expect(screen.getByText("Este item será ignorado: não entra no estoque.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    expect(screen.getByText("Confirmar nota no servidor?")).toBeOnTheScreen();
    expect(screen.getByText("Aprovar 3 item(ns), rejeitar 1 item(ns). 1 novo(s) produto(s).")).toBeOnTheScreen();
    expect(screen.getByText("Criar: SERUM VIT C (item #103, 3 un).")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(/Autorizo criar 1 produto/));
    await fireEvent.press(screen.getByText("Confirmar alterações"));

    expect(await screen.findByText("Confirmada no servidor")).toBeOnTheScreen();
    expect(screen.getByText("3 aceito(s) · 1 rejeitado(s).")).toBeOnTheScreen();
    expect(screen.getByText("Item #101: aceito, produto #17, 5 un.")).toBeOnTheScreen();
    expect(m.confirmar).toHaveBeenCalledWith(42, { itens: [
      { itemId: 101, acao: "ASSOCIAR", produtoId: 17, criarNovo: false, nomeNovo: null, quantidade: 5, valorUnitario: 25 },
      { itemId: 102, acao: "ASSOCIAR", produtoId: 18, criarNovo: false, nomeNovo: null, quantidade: 2, valorUnitario: 40 },
      { itemId: 103, acao: "CRIAR_NOVO", produtoId: null, criarNovo: true, nomeNovo: "SERUM VIT C", quantidade: 3, valorUnitario: 59.9 },
      { itemId: 104, acao: "REJEITAR", produtoId: null, criarNovo: false, nomeNovo: null, quantidade: null, valorUnitario: null },
    ] });
  });
});

describe("RevisaoNota (componente)", () => {
  async function abrir(nota: NotaResposta = notaEmRevisao()) {
    const callbacks = { onConfirmada: jest.fn(), onEstado: jest.fn(), onConsultar: jest.fn() };
    await renderTela(<RevisaoNota nota={nota} {...callbacks} />, { cadastros: false, auth: false });
    return callbacks;
  }

  test("catálogo indisponível permite tentar de novo", async () => {
    m.produtos.mockRejectedValueOnce(new Error("x")).mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(catalogo);
    await abrir();
    expect(await screen.findByText("Não foi possível carregar produtos desta conta. Tente novamente.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar carregar novamente"));
    expect(await screen.findByText("Não foi possível carregar produtos desta conta. Tente novamente.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar carregar novamente"));
    await waitFor(() => expect(screen.queryByText(/Não foi possível carregar produtos/)).not.toBeOnTheScreen());
  });

  test("item sugerido com confiança média: a usuária decide cadastrar como novo", async () => {
    await abrir(notaEmRevisao([itensRevisao[1]]));
    expect(await screen.findByText("Decisão pendente: confirme se é o mesmo produto.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Não, cadastrar novo"));
    expect(screen.getByText(/Vai cadastrar o produto “CREME HIDRAT 200ML” · \+2 un · custo R\$ 40,00/)).toBeOnTheScreen();
  });

  test("quantidade inválida impede conferir", async () => {
    await abrir(notaEmRevisao([itensRevisao[0]]));
    await fireEvent.press(await screen.findByText("Alterar este item"));
    await fireEvent.changeText(screen.getByLabelText("Quantidade inteira, item 101"), "abc");
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    expect(screen.getByText("Corrija a quantidade e o custo do item 101.")).toBeOnTheScreen();
  });

  test("busca e escolhe outro produto; nome do novo produto é obrigatório", async () => {
    await abrir(notaEmRevisao([itensRevisao[2]]));
    await fireEvent.press(await screen.findByText("Alterar este item"));
    await fireEvent.press(screen.getByText("Somar a produto existente"));
    expect(screen.getByText(/Vai somar ao produto “escolha um produto”/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Buscar produto, item 103"), "zzz");
    expect(screen.getByText("Nenhum produto encontrado para “zzz”.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Buscar produto, item 103"), "creme");
    await fireEvent.press(screen.getByLabelText("Creme hidratante, produto 18, item 103"));
    await fireEvent.changeText(screen.getByLabelText("Custo unitário em reais, item 103"), "1.234,5");
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    expect(screen.getByText("Aprovar 1 item(ns), rejeitar 0 item(ns). 0 novo(s) produto(s).")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Voltar à revisão"));
    expect(screen.queryByText("Confirmar nota no servidor?")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Cadastrar como novo"));
    await fireEvent.changeText(screen.getByLabelText("Nome do novo produto, item 103"), "   ");
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    expect(screen.getByText("Informe um nome válido para o item 103.")).toBeOnTheScreen();
  });

  test("sem produtos na conta avisa ao tentar somar", async () => {
    m.produtos.mockResolvedValueOnce([]);
    await abrir(notaEmRevisao([itensRevisao[2]]));
    await fireEvent.press(await screen.findByText("Alterar este item"));
    await fireEvent.press(screen.getByText("Somar a produto existente"));
    expect(screen.getByText("Nenhum produto disponível.")).toBeOnTheScreen();
  });

  test("conflito: o servidor informa outro estado e a revisão recomeça", async () => {
    m.confirmar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 409));
    m.consultar.mockResolvedValueOnce({ ...notaEmRevisao(), status: "DESCARTADA" });
    const { onEstado } = await abrir(notaEmRevisao([itensRevisao[0]]));
    await screen.findByText(/Vai somar ao produto “Protetor solar”/);
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    await fireEvent.press(screen.getByText("Confirmar alterações"));
    expect(await screen.findByText(/O servidor informa DESCARTADA/)).toBeOnTheScreen();
    expect(onEstado).toHaveBeenCalledWith(expect.objectContaining({ status: "DESCARTADA" }));
  });

  test("conflito com nota já confirmada conta como confirmada", async () => {
    m.confirmar.mockRejectedValueOnce(new ErroNotaFiscal("TIMEOUT"));
    m.consultar.mockResolvedValueOnce(notaConfirmada());
    const { onConfirmada } = await abrir(notaEmRevisao([itensRevisao[0]]));
    await screen.findByText(/Vai somar ao produto “Protetor solar”/);
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    await fireEvent.press(screen.getByText("Confirmar alterações"));
    await waitFor(() => expect(onConfirmada).toHaveBeenCalledWith(resumo));
  });

  test("resposta incerta bloqueia novas ações até consultar o servidor", async () => {
    m.confirmar.mockRejectedValueOnce(new ErroNotaFiscal("REDE"));
    m.consultar.mockRejectedValueOnce(new ErroNotaFiscal("REDE"));
    const { onConsultar } = await abrir(notaEmRevisao([itensRevisao[0]]));
    await screen.findByText(/Vai somar ao produto “Protetor solar”/);
    await fireEvent.press(screen.getByText("Conferir todas as decisões"));
    await fireEvent.press(screen.getByText("Confirmar alterações"));
    expect(await screen.findByText(/Não foi possível determinar se a nota foi confirmada/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Conferir todas as decisões" })).toBeDisabled();
    await fireEvent.press(screen.getByText("Consultar estado no servidor"));
    expect(onConsultar).toHaveBeenCalled();
  });

  test("descarta a nota após confirmar", async () => {
    m.descartar.mockResolvedValueOnce(undefined);
    const { onEstado } = await abrir();
    await fireEvent.press(screen.getByText("Descartar nota"));
    expect(screen.getByText("Descartar nota?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cancelar"));
    await fireEvent.press(screen.getByText("Descartar nota"));
    await fireEvent.press(screen.getByText("Descartar"));
    await waitFor(() => expect(onEstado).toHaveBeenCalledWith(expect.objectContaining({ status: "DESCARTADA" })));
  });

  test("descarte de nota inexistente e descarte incerto", async () => {
    m.descartar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 404)).mockRejectedValueOnce(new Error("falhou"));
    m.consultar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 404));
    await abrir();
    await fireEvent.press(screen.getByText("Descartar nota"));
    await fireEvent.press(screen.getByText("Descartar"));
    expect(await screen.findByText("Nota não encontrada nesta conta. Nenhum descarte foi confirmado.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Descartar nota"));
    await fireEvent.press(screen.getByText("Descartar"));
    expect(await screen.findByText("Não foi possível determinar o descarte. Consulte novamente o estado da nota.")).toBeOnTheScreen();
  });

  test("descarte com conflito devolve o estado atual da nota", async () => {
    m.descartar.mockRejectedValueOnce(new ErroNotaFiscal("HTTP", 409));
    m.consultar.mockResolvedValueOnce(notaConfirmada());
    const { onEstado } = await abrir();
    await fireEvent.press(screen.getByText("Descartar nota"));
    await fireEvent.press(screen.getByText("Descartar"));
    await waitFor(() => expect(onEstado).toHaveBeenCalledWith(expect.objectContaining({ status: "CONFIRMADA" })));
  });
});
