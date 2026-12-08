import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerLimitesWFS } from '../src/lib/ogc/wfs/filtros.ts';
import * as construtor from '../src/lib/ogc/wfs/filtros.ts';

test('limites WFS aceitam vazio, inteiro positivo e coordenadas CRS:84', () => {
  assert.deepEqual(lerLimitesWFS('', ''), {});
  assert.deepEqual(lerLimitesWFS('1500', '-50,-20,-40,-10'), { count: 1500, bbox: [-50,-20,-40,-10] });
  for (const count of ['0','-1','1.5','Infinity','2e3','9007199254740992']) assert.throws(() => lerLimitesWFS(count,''));
  for (const bbox of ['1,2,3', '1,,3,4', 'a,2,3,4', '-181,0,0,10', '-50,-91,-40,10', '-40,0,-50,10', '-50,20,-40,10']) assert.throws(() => lerLimitesWFS('',bbox));
});

test('filtro espacial visual produz GML longitude/latitude com CRS explícito', () => {
  assert.equal(typeof construtor.filtroEspacial, 'function');
  const campo = { nome: 'geom', referencia: 'geom', tipo: 'geometria' as const };
  const xml = construtor.filtroEspacial(campo, 'Intersects', { tipo: 'Polygon', coordenadas: [[-50,-20],[-40,-20],[-40,-10],[-50,-20]] });
  assert.match(xml, /<fes:Intersects><fes:ValueReference>geom<\/fes:ValueReference>/);
  assert.match(xml, /srsName="urn:ogc:def:crs:OGC::CRS84"/);
  assert.match(xml, /<gml:posList>-50 -20 -40 -20 -40 -10 -50 -20<\/gml:posList>/);
  assert.throws(() => construtor.filtroEspacial(campo, 'Inválido', { tipo: 'Point', coordenadas: [[-47,-15]] }));
  assert.throws(() => construtor.filtroEspacial(campo, 'Intersects', { tipo: 'Point', coordenadas: [[200,-15]] }));
  assert.throws(() => construtor.filtroEspacial(campo, 'Intersects', { tipo: 'Polygon', coordenadas: [[-50,-20],[-40,-20],[-40,-10],[-30,-10]] }));
});

test('valores tipados rejeitam números e datas inválidos e protegem curingas', () => {
  const campo = { nome: 'valor', referencia: 'valor', tipo: 'numero' as const };
  assert.match(construtor.filtroAtributo(campo, 'PropertyIsGreaterThan', '1000.25'), /<fes:Literal>1000.25<\/fes:Literal>/);
  for (const valor of ['1.000,25','NaN','Infinity','1e999']) assert.throws(() => construtor.filtroAtributo(campo, 'PropertyIsEqualTo',valor));
  assert.throws(() => construtor.filtroAtributo({ ...campo, tipo: 'inteiro' }, 'PropertyIsEqualTo','1.5'));
  assert.throws(() => construtor.filtroAtributo({ ...campo, tipo: 'data' }, 'PropertyIsEqualTo','2025-02-29'));
  assert.match(construtor.filtroAtributo({ ...campo, tipo: 'data' }, 'PropertyIsEqualTo','2024-02-29'), /2024-02-29/);
  assert.throws(() => construtor.filtroAtributo({ ...campo, tipo: 'booleano' }, 'PropertyIsGreaterThan','true'));
  assert.match(construtor.filtroAtributo({ ...campo, tipo: 'texto' }, 'PropertyIsLike','a*?!'), /<fes:Literal>\*a!\*!\?!!\*<\/fes:Literal>/);
});

test('condição visual de texto gera FES com escape de valores e propriedade qualificada', () => {
  assert.equal(typeof construtor.filtroAtributo, 'function');
  const xml = construtor.filtroAtributo({ nome: 'nome', referencia: 'd:nome', namespace: 'https://dados.example/d', tipo: 'texto' }, 'PropertyIsEqualTo', 'Rio & <Sul>');
  assert.equal(xml, '<fes:Filter xmlns:fes="http://www.opengis.net/fes/2.0" xmlns:d="https://dados.example/d"><fes:PropertyIsEqualTo><fes:ValueReference>d:nome</fes:ValueReference><fes:Literal>Rio &amp; &lt;Sul&gt;</fes:Literal></fes:PropertyIsEqualTo></fes:Filter>');
});

test('resultado de contagem só pertence ao mesmo filtro efetivo, sem depender do rascunho', () => {
  assert.equal(typeof construtor.mesmosFiltrosWFS, 'function');
  assert.equal(construtor.mesmosFiltrosWFS(undefined, {}), true);
  assert.equal(construtor.mesmosFiltrosWFS({ count: 10 }, undefined), false);
  assert.equal(construtor.mesmosFiltrosWFS({ count: 10 }, { count: 20 }), false);
  assert.equal(construtor.mesmosFiltrosWFS({ bbox: [-50,-20,-40,-10] }, { bbox: [-50,-20,-40,-10] }), true);
  assert.equal(construtor.mesmosFiltrosWFS({ bbox: [-50,-20,-40,-10] }, { bbox: [-49,-20,-40,-10] }), false);
  assert.equal(construtor.mesmosFiltrosWFS({ filter: '<Filter>A</Filter>' }, { filter: '<Filter>B</Filter>' }), false);
});
