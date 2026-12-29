import {
  REQUIRED_TOPICS,
  mockNormalizeFaqText,
  mockNormalizeFaqText2,
  makeFilterFaqItems,
  makeFilterFaqItems2,
  makeFilterFaqItems3,
  makeFilterFaqItems4,
  makeFilterFaqItems5,
  makeFilterFaqItems6,
} from './mocks/faq.mock';
import { describe, expect, it } from 'vitest';
import { FAQ_ITEMS, FAQ_TOPICS, faqTopic, filterFaqItems, normalizeFaqText } from '../../src/public/faq';

/**
 * El FAQ público cubre cinco temas y su filtro debe funcionar con texto libre
 * (sin tildes) y con tema. Los anclas se derivan de los ids, así que tienen que
 * ser únicos y estables.
 */

describe('datos del FAQ', () => {
  it('publica los cinco temas pedidos, cada uno con preguntas', () => {
    const topicIds = FAQ_TOPICS.map((info) => info.id);
    expect(topicIds).toEqual(REQUIRED_TOPICS);

    REQUIRED_TOPICS.forEach((topic) => {
      const items = FAQ_ITEMS.filter((item) => item.topic === topic);
      expect(items.length).toBeGreaterThan(0);
    });
  });

  it('usa ids únicos y aptos para ancla', () => {
    const ids = FAQ_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9-]+$/));
  });

  it('cada pregunta trae respuesta y su tema existe', () => {
    FAQ_ITEMS.forEach((item) => {
      expect(faqTopic(item.topic)).toBeDefined();
      expect(item.answer.length).toBeGreaterThan(0);
      item.answer.forEach((paragraph) => expect(paragraph.trim()).not.toBe(''));
    });
  });
});

describe('normalizeFaqText', () => {
  it('ignora mayúsculas y tildes', () => {
    expect(normalizeFaqText(mockNormalizeFaqText)).toBe('cancelacion');
    expect(normalizeFaqText(mockNormalizeFaqText2)).toBe('llave');
  });
});

describe('filterFaqItems', () => {
  it('sin filtro devuelve todo', () => {
    expect(filterFaqItems(FAQ_ITEMS)).toHaveLength(FAQ_ITEMS.length);
  });

  it('filtra por tema', () => {
    const tarjeta = filterFaqItems(FAQ_ITEMS, makeFilterFaqItems());
    expect(tarjeta.length).toBeGreaterThan(0);
    expect(tarjeta.every((item) => item.topic === 'tarjeta')).toBe(true);
  });

  it('encuentra por texto sin tildes', () => {
    const results = filterFaqItems(FAQ_ITEMS, makeFilterFaqItems2());
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((item) => item.topic === 'cancelacion')).toBe(true);
  });

  it('encuentra por palabra clave dentro de la respuesta', () => {
    const results = filterFaqItems(FAQ_ITEMS, makeFilterFaqItems3());
    expect(results.length).toBeGreaterThan(0);
  });

  it('combina tema y texto', () => {
    const results = filterFaqItems(FAQ_ITEMS, makeFilterFaqItems4());
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((item) => item.topic === 'llave')).toBe(true);

    expect(filterFaqItems(FAQ_ITEMS, makeFilterFaqItems5())).toHaveLength(0);
  });

  it('devuelve vacío cuando no hay coincidencias', () => {
    expect(filterFaqItems(FAQ_ITEMS, makeFilterFaqItems6())).toHaveLength(0);
  });
});
