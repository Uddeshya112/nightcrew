export interface ModelInfo { name: string; supportedGenerationMethods?: string[] }
/** The newest stable Flash model in a key's list, so nothing breaks when an old model is retired. */
export function newestFlash(models: ModelInfo[]): string | undefined {
  return models.flatMap((m) => {
    const v = /^models\/(gemini-(\d+)(?:\.(\d+))?-flash)$/.exec(m.name);
    return v && m.supportedGenerationMethods?.includes('generateContent') ? [{ name: v[1]!, major: Number(v[2]), minor: Number(v[3] ?? 0) }] : [];
  }).sort((a, b) => b.major - a.major || b.minor - a.minor)[0]?.name;
}
