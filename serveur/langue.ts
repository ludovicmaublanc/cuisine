// Dit si une légende est écrite dans une autre langue que le français, en comptant les petits mots de chaque langue.
const MOTS: Record<string, string[]> = {
  fr: 'le la les des du de et un une avec pour dans sur au aux puis pendant votre vos ou en est ajoutez ajouter mélangez mélanger'.split(' '),
  en: 'the and of with to in for a an your until into then add mix it on or is at from minutes'.split(' '),
  es: 'el los las y con de una un para por hasta en del al su que añadir'.split(' '),
  it: 'il lo gli di e con per una un nel fino della del le la che aggiungere'.split(' '),
  pt: 'o os as e com de uma um para até em do da no na que'.split(' '),
  de: 'der die das und mit für in den dem ein eine bis auf zu von dann'.split(' '),
};

export function aTraduire(legende: string): boolean {
  const mots = legende.toLowerCase().replace(/[#@]\S+/g, ' ').match(/[a-zà-ÿœæß]+/g) || [];
  const points: Record<string, number> = {};
  for (const l of Object.keys(MOTS)) points[l] = mots.filter((m) => MOTS[l].includes(m)).length;
  const { fr, ...autres } = points;
  const max = Math.max(...Object.values(autres));
  // Au moindre doute, la légende reste telle quelle.
  return max >= 3 && max > fr * 1.3;
}

// Les mots-clés n'apportent rien à la recette et se traduisent mal.
export function sansMotsCles(legende: string): string {
  return legende.replace(/#[^\s#]+/g, '').replace(/[ \t]+$/gm, '').trim();
}
