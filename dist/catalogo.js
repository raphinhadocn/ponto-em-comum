const response = await fetch(new URL('./catalogo.json', import.meta.url));
if (!response.ok) throw new Error('Não foi possível carregar os dados de Palhoça.');
export const catalogo = await response.json();
