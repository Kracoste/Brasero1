/**
 * Versions d'un brasero (finition × plancha × diamètre) stockées dans `configurations`.
 * Le libellé est construit côté client, puis relu côté serveur pour retrouver le prix en base :
 * le prix envoyé par le navigateur n'est jamais utilisé pour facturer.
 */
const FINISHES: Record<string, string> = { peint: 'Acier peint', corten: 'Acier corten' };
const PLANCHAS: Record<string, string> = { acier: 'plancha acier', inox: 'plancha inox' };

type Configurations = Record<string, { diameters?: Record<string, { price?: number | null }> } | null | undefined>;

export function configVariantLabel(finish: string, plancha: string, diameter: number | string): string {
  return `${FINISHES[finish] ?? finish}, ${PLANCHAS[plancha] ?? plancha}, Ø${diameter} cm`;
}

/**
 * Prix en base de la version correspondant au libellé.
 * `basePrice` est utilisé quand la version existe sans prix propre, comme à l'affichage.
 * Renvoie null si le libellé ne correspond à aucune version vendue.
 */
export function resolveConfigVariantPrice(
  configurations: unknown,
  label: string,
  basePrice: number,
  baseDiameter?: number | null,
): number | null {
  if (!configurations || typeof configurations !== 'object') return null;
  const configs = configurations as Configurations;
  for (const [key, config] of Object.entries(configs)) {
    const [finish, plancha] = key.split('-');
    for (const [diameter, data] of Object.entries(config?.diameters ?? {})) {
      if (configVariantLabel(finish, plancha, diameter) === label) {
        return typeof data?.price === 'number' ? data.price : basePrice;
      }
    }
  }
  // Combinaison proposée sans prix propre : la fiche affiche le prix du produit
  if (baseDiameter) {
    for (const finish of Object.keys(FINISHES)) {
      for (const plancha of Object.keys(PLANCHAS)) {
        if (configVariantLabel(finish, plancha, baseDiameter) === label) return basePrice;
      }
    }
  }
  return null;
}
