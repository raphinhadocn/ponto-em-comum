const response = await fetch(new URL('./recursos.json', import.meta.url));
if (!response.ok) throw new Error('Não foi possível carregar os dados de Palhoça.');
export const recursos = await response.json();
