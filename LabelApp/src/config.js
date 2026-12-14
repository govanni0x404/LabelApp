// Configuración de la conexión con la intranet de DataMaule.
// Igual que Integracion_Maquinas_Pos: el cliente ingresa con SU ApiKey y se valida en api/Conexiones.

export const INTRANET_CONEXIONES_URL = 'https://datamaule.cl/miIntranet/index.php/api/Conexiones';

// Número de LabelApp en la intranet (tabla de softwares).
// 0 = todavía no existe: la validación queda APAGADA y la app entra como antes.
// Cuando lo crees en la intranet, pon aquí su número y genera la app de nuevo.
export const INTRANET_ID_SOFTWARE = 0;

// Días que la app se puede usar sin internet desde la última validación correcta.
export const DIAS_SIN_CONEXION = 7;
