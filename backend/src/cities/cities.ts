/**
 * Municipios de Colombia según la DIVIPOLA del DANE
 * (https://www.datos.gov.co/resource/gdxc-w37w, CC BY-SA 4.0).
 * Los nombres de Bogotá, Cali, Cartagena y Cúcuta están abreviados.
 */
import rows from './municipalities.json';

export interface City {
  /** Código DANE de 5 dígitos. */
  code: string;
  name: string;
  department: string;
}

export const CITIES: City[] = rows.map(([code, name, department]) => ({
  code,
  name,
  department,
}));

const BY_CODE = new Map(CITIES.map((city) => [city.code, city]));

export const findCity = (code: string): City | undefined => BY_CODE.get(code);

export const plainText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
