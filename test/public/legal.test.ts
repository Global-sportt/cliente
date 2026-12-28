import { sampleData } from './mocks/legal.mock';
import { describe, expect, it } from 'vitest';
import {
  LEGAL_DOCUMENTS,
  LEGAL_FOOTER_LINKS,
  legalDocument,
  legalStatusLabel,
} from '../../src/public/legal';

/**
 * Los documentos legales son borradores señalados, no condiciones definitivas.
 * Estos tests fijan que cada documento esté versionado, enlazado desde el pie y
 * con sus puntos abiertos de revisión a la vista.
 */
describe('documentos legales', () => {
  it('publica los cinco documentos pedidos en secciones distintas', () => {
    expect(LEGAL_DOCUMENTS.map((document) => document.slug)).toEqual([
      'terminos',
      'privacidad',
      'tratamiento-de-datos',
      'pagos',
      'cancelaciones',
    ]);

    const paths = LEGAL_DOCUMENTS.map((document) => document.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('versiona y fecha cada documento, marcado como borrador', () => {
    LEGAL_DOCUMENTS.forEach((document) => {
      expect(document.version).toMatch(/^\d+\.\d+$/);
      expect(document.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(document.history[0]?.version).toBe(document.version);
      expect(legalStatusLabel(document.status)).toMatch(/revisión legal/i);
    });
  });

  it('deja a la vista los puntos pendientes de revisión legal', () => {
    LEGAL_DOCUMENTS.forEach((document) => {
      expect(document.sections.length).toBeGreaterThan(0);
      const pending = document.sections.flatMap((section) => section.pending ?? []);
      expect(pending.length).toBeGreaterThan(0);
    });
  });

  it('no inventa la política de reembolso: la declara pendiente', () => {
    const cancelaciones = legalDocument(sampleData.cancelaciones);
    expect(cancelaciones).toBeDefined();

    const reembolsos = cancelaciones?.sections.find((section) => section.id === 'reembolsos');
    expect(reembolsos).toBeDefined();
    expect(reembolsos?.pending?.length).toBeGreaterThan(0);
    expect(reembolsos?.paragraphs.join(' ')).toMatch(/no establece/i);
  });

  it('el aviso de tratamiento explica la autorización del formulario', () => {
    const tratamiento = legalDocument(sampleData.tratamientoDeDatos);
    const autorizacion = tratamiento?.sections.find((section) => section.id === 'autorizacion');

    expect(autorizacion?.paragraphs.join(' ')).toMatch(/autoriza/i);
  });

  it('resuelve por slug y devuelve undefined si no existe', () => {
    expect(legalDocument(sampleData.terminos)?.path).toBe('/terminos');
    expect(legalDocument(sampleData.inexistente)).toBeUndefined();
  });
});

describe('enlaces legales del pie', () => {
  it('reproduce los documentos con su versión', () => {
    expect(LEGAL_FOOTER_LINKS).toHaveLength(LEGAL_DOCUMENTS.length);
    LEGAL_FOOTER_LINKS.forEach((link, index) => {
      const document = LEGAL_DOCUMENTS[index];
      expect(link.to).toBe(document?.path);
      expect(link.label).toBe(document?.title);
      expect(link.version).toBe(document?.version);
    });
  });
});
