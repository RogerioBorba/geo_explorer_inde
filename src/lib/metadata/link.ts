/** Abre o endereço anunciado em MetadataURL na página de leitura do registro. */
export function urlDoMetadado(link: string): string {
  return `/metadado?link=${encodeURIComponent(link)}`;
}

/** Links externos são dados não confiáveis, mesmo quando publicados em um registro ISO. */
export function linkHttpSeguro(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
