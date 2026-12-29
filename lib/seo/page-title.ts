/**
 * Le layout racine ajoute " | Atelier LBF" à chaque titre.
 * Si le titre contient déjà la marque, on le rend absolu pour éviter le doublon.
 */
export function brandedTitle(title: string): string | { absolute: string } {
  return title.includes("Atelier LBF") ? { absolute: title } : title;
}
