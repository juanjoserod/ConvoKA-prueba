/**
 * Static lookup of team shield URLs from LigaPro.
 * Used as fallback when opponent_logo is not yet stored in the DB.
 */
const RAW_LOGOS: Record<string, string> = {
  // Apertura 2025
  'Frozono': 'https://sistema.ligapro.uy/arch/equipos/escudos/67dd854c1a597.jpeg',
  'Inter Nados FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/62b65c28724b5.jpg',
  'La Junta FC (Lun)': 'https://sistema.ligapro.uy/arch/equipos/escudos/6807db027385d.jpeg',
  'Castillo F.C': 'https://sistema.ligapro.uy/arch/equipos/escudos/6847199371641.jpeg',
  'Kraken F.C': 'https://sistema.ligapro.uy/arch/equipos/escudos/5f073d956b1cc.png',
  'El Noso': 'https://sistema.ligapro.uy/arch/equipos/escudos/66bf564ddbf2b.png',
  'La Dinastía': 'https://sistema.ligapro.uy/arch/equipos/escudos/679d0ae9c99f6.png',
  'La Coloña FC.': 'https://sistema.ligapro.uy/arch/equipos/escudos/672913e9cea0c.png',
  'Humble FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/67dc61e1aa2bc.png',
  'Alpargatas FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/625d9f34366f2.png',
  'Champortuario': 'https://sistema.ligapro.uy/arch/equipos/escudos/678526797aa78.jpg',
  // Copa de Verano 2025
  'La Scabioneta FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/6480dd733c300.jpg',
  'Inside Lecce': 'https://sistema.ligapro.uy/arch/equipos/escudos/69399a0a58dde.jpeg',
  'La Cachimba': 'https://sistema.ligapro.uy/arch/equipos/escudos/68544c1b22c52.PNG',
  'F.C. Barril (Lun)': 'https://sistema.ligapro.uy/arch/equipos/escudos/679bad26df0fe.png',
  'FULLMINE F.C': 'https://sistema.ligapro.uy/arch/equipos/escudos/67e198d016d17.jpeg',
  'Backys FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/697b8097257bd.jpeg',
  'Fernetbahce Fútbol Club': 'https://sistema.ligapro.uy/arch/equipos/escudos/661843182dc5e.jpg',
  'C.A son pibitos': 'https://sistema.ligapro.uy/arch/equipos/escudos/6980bdfb1e3e6.jpeg',
  'La Acadé': 'https://sistema.ligapro.uy/arch/equipos/escudos/6785626002709.png',
  'Sportivo Postiglione': 'https://sistema.ligapro.uy/arch/equipos/escudos/5f161ca585a7f.png',
  'Elerlin FC.': 'https://sistema.ligapro.uy/arch/equipos/escudos/667b0f864ab6b.jpeg',
  'Guineas F.C': 'https://sistema.ligapro.uy/arch/equipos/escudos/68a89cfbab96c.jpeg',
  'Los Pibes FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/625d9eb71718f.png',
  'Rusticidad F.C': 'https://sistema.ligapro.uy/arch/equipos/escudos/684718a16f4b6.jpeg',
  'Gesell FC': 'https://sistema.ligapro.uy/arch/equipos/escudos/69402a29e2e8f.jpeg',
}

/** Normalized lowercase keys for case-insensitive + trimmed lookup */
const LOGOS_LOWER: Record<string, string> = Object.fromEntries(
  Object.entries(RAW_LOGOS).map(([k, v]) => [k.toLowerCase().trim(), v])
)

/**
 * Returns a team logo URL from the static lookup.
 * Falls back to null if not found.
 */
export function getTeamLogo(teamName: string | null | undefined): string | null {
  if (!teamName) return null
  const key = teamName.toLowerCase().trim()
  return LOGOS_LOWER[key] ?? null
}
