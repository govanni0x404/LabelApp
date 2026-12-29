// Colores, tamaños y sombras compartidos por todas las pantallas.
// Si quieres cambiar el color principal de la app, cámbialo aquí.

export const colors = {
  primary: '#4f46e5',
  primaryDark: '#4338ca',
  primarySoft: '#eef2ff',
  bg: '#f4f5fb',
  card: '#ffffff',
  border: '#e5e7eb',
  text: '#111827',
  textMuted: '#6b7280',
  textSoft: '#9ca3af',
  success: '#059669',
  successSoft: '#d1fae5',
  warning: '#d97706',
  warningSoft: '#fef3c7',
  danger: '#dc2626',
  dangerSoft: '#fee2e2',
  sky: '#0284c7',
  violet: '#7c3aed',
  amber: '#d97706',
  emerald: '#059669',
  white: '#ffffff',
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const shadow = {
  shadowColor: '#1e1b4b',
  shadowOpacity: 0.08,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};

export const headerOptions = {
  headerStyle: { backgroundColor: colors.primary },
  headerTintColor: colors.white,
  headerTitleStyle: { fontWeight: '700' },
  cardStyle: { backgroundColor: colors.bg },
};
