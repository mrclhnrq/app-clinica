// Testes unitários dos componentes visuais compartilhados.
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@/components/Button";
import { ConfirmModal } from "@/components/ConfirmModal";
import { FilterChips } from "@/components/FilterChips";
import { LabeledInput } from "@/components/LabeledInput";
import { PasswordInput } from "@/components/PasswordInput";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SearchInput } from "@/components/SearchInput";
import { StatusTag } from "@/components/StatusTag";
import { Tag } from "@/components/Tag";
import { ForcaSenha } from "@/components/perfil/ForcaSenha";
import { EstoqueTag } from "@/components/produtos/EstoqueTag";

describe("Button", () => {
  test("mostra o título e chama onPress", async () => {
    const onPress = jest.fn();
    await render(<Button title="Salvar" onPress={onPress} />);
    await fireEvent.press(screen.getByText("Salvar"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test("desabilitado não dispara o clique", async () => {
    const onPress = jest.fn();
    await render(<Button title="Salvar" onPress={onPress} disabled variant="danger" />);
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole("button")).toBeDisabled();
  });

  test("carregando troca o texto por indicador e bloqueia", async () => {
    const onPress = jest.fn();
    await render(<Button title="Entrar" onPress={onPress} loading pill variant="secondary" />);
    expect(screen.queryByText("Entrar")).not.toBeOnTheScreen();
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByRole("button")).toBeBusy();
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("FilterChips", () => {
  test("troca o filtro selecionado", async () => {
    const onChange = jest.fn();
    const options = [{ value: "todos", label: "Todos" }, { value: "ativos", label: "Ativos" }];
    await render(<FilterChips options={options} value="todos" onChange={onChange} />);
    await fireEvent.press(screen.getByText("Ativos"));
    expect(onChange).toHaveBeenCalledWith("ativos");
  });
});

describe("ScreenHeader", () => {
  test("mostra o título e a seta de voltar quando há onBack", async () => {
    const onBack = jest.fn();
    await render(<ScreenHeader title="Clientes" onBack={onBack} right={<Text>Ação</Text>} />);
    expect(screen.getByText("Clientes")).toBeOnTheScreen();
    expect(screen.getByText("Ação")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(onBack).toHaveBeenCalled();
  });

  test("sem onBack não mostra a seta", async () => {
    await render(<ScreenHeader title="Home" />);
    expect(screen.queryByLabelText("Voltar")).not.toBeOnTheScreen();
  });
});

describe("campos de texto", () => {
  test("SearchInput repassa a digitação", async () => {
    const onChangeText = jest.fn();
    await render(<SearchInput placeholder="Buscar cliente..." onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar cliente..."), "Maria");
    expect(onChangeText).toHaveBeenCalledWith("Maria");
  });

  test("LabeledInput mostra rótulo e erro", async () => {
    await render(<LabeledInput label="E-mail:" placeholder="Digite" error="E-mail inválido" />);
    expect(screen.getByText("E-mail:")).toBeOnTheScreen();
    expect(screen.getByText("E-mail inválido")).toBeOnTheScreen();
  });

  test("PasswordInput esconde a senha e alterna a visibilidade", async () => {
    await render(<PasswordInput placeholder="Senha" />);
    const campo = () => screen.getByPlaceholderText("Senha");
    expect(campo().props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText("Mostrar senha"));
    expect(campo().props.secureTextEntry).toBe(false);
    expect(screen.getByLabelText("Ocultar senha")).toBeOnTheScreen();
  });
});

describe("etiquetas", () => {
  test("Tag e StatusTag", async () => {
    await render(<><Tag label="Novo" tone="info" /><StatusTag ativo /><StatusTag ativo={false} /></>);
    expect(screen.getByText("Novo")).toBeOnTheScreen();
    expect(screen.getByText("Ativo")).toBeOnTheScreen();
    expect(screen.getByText("Inativo")).toBeOnTheScreen();
  });

  test.each([
    [20, "Em Estoque"],
    [3, "Estoque Baixo"],
    [0, "Sem Estoque"],
  ])("EstoqueTag com %p unidades mostra %s", async (estoque, texto) => {
    await render(<EstoqueTag estoque={estoque} />);
    expect(screen.getByText(texto)).toBeOnTheScreen();
  });
});

describe("ForcaSenha", () => {
  test("mostra o nível e as regras da política", async () => {
    await render(<ForcaSenha senha="Abcdef1!" />);
    expect(screen.getByText("Forte")).toBeOnTheScreen();
    expect(screen.getByText("Mínimo de 8 caracteres")).toBeOnTheScreen();
    expect(screen.getByText("1 caractere especial")).toBeOnTheScreen();
  });
});

describe("ConfirmModal", () => {
  test("confirma e cancela", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmModal visible title="Excluir cliente?" message="Esta ação inativa o cadastro." warning="Pode ser desfeita."
        onConfirm={onConfirm} onCancel={onCancel} />
    );
    expect(screen.getByText("Pode ser desfeita.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Excluir"));
    await fireEvent.press(screen.getByText("Cancelar"));
    expect(onConfirm).toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });
});
