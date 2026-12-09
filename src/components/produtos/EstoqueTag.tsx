import { Tag, TagTone } from "@/components/Tag";
import { NivelEstoque, nivelEstoque } from "@/utils/estoque";

const ROTULOS: Record<NivelEstoque, { label: string; tone: TagTone }> = {
  baixo: { label: "Baixo", tone: "danger" },
  medio: { label: "Médio", tone: "warning" },
  alto: { label: "Alto", tone: "success" },
};

export function EstoqueTag({ estoque }: { estoque: number }) {
  const { label, tone } = ROTULOS[nivelEstoque(estoque)];
  return <Tag label={label} tone={tone} />;
}
