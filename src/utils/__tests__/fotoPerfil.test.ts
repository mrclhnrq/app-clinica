// Testes da escolha de foto de perfil: galeria com recorte, redução e conversão para data URI.
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator } from "expo-image-manipulator";
import { escolherFotoDaGaleria } from "@/utils/fotoPerfil";

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: "jpeg" } }));

const abrirGaleria = ImagePicker.launchImageLibraryAsync as jest.Mock;
const manipular = ImageManipulator.manipulate as jest.Mock;

function prepararManipulador(base64: string | undefined) {
  const saveAsync = jest.fn().mockResolvedValue({ base64 });
  const contexto = { resize: jest.fn(), renderAsync: jest.fn().mockResolvedValue({ saveAsync }) };
  manipular.mockReturnValue(contexto);
  return { contexto, saveAsync };
}

test("cancelar a galeria devolve null", async () => {
  abrirGaleria.mockResolvedValueOnce({ canceled: true, assets: null });
  await expect(escolherFotoDaGaleria()).resolves.toBeNull();
  abrirGaleria.mockResolvedValueOnce({ canceled: false, assets: [] });
  await expect(escolherFotoDaGaleria()).resolves.toBeNull();
});

test("foto deitada é reduzida pela altura e vira JPEG em base64", async () => {
  abrirGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///foto.jpg", width: 1200, height: 900 }] });
  const { contexto, saveAsync } = prepararManipulador("QUJD");
  await expect(escolherFotoDaGaleria()).resolves.toBe("data:image/jpeg;base64,QUJD");
  expect(contexto.resize).toHaveBeenCalledWith({ height: 400 });
  expect(saveAsync).toHaveBeenCalledWith({ format: "jpeg", compress: 0.7, base64: true });
  expect(abrirGaleria).toHaveBeenCalledWith(expect.objectContaining({ allowsEditing: true, aspect: [1, 1] }));
});

test("foto em pé pequena mantém a largura original", async () => {
  abrirGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///foto.jpg", width: 300, height: 600 }] });
  const { contexto } = prepararManipulador("eA==");
  await escolherFotoDaGaleria();
  expect(contexto.resize).toHaveBeenCalledWith({ width: 300 });
});

test("sem base64 avisa que não conseguiu processar", async () => {
  abrirGaleria.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///foto.jpg", width: 500, height: 500 }] });
  prepararManipulador(undefined);
  await expect(escolherFotoDaGaleria()).rejects.toThrow("Não foi possível processar a imagem selecionada.");
});
