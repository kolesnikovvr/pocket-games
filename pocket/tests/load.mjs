import fs from 'node:fs';
import { open } from '../docs/core.js';
const at = p => fs.readFileSync(new URL('../docs/' + p, import.meta.url));
export const core = () => open(at('pocket.wasm'), ['sans', 'sans-bold', 'serif'].map(n => at(`fonts/pocket-${n}.ttf`)));
export const sample = {
  paper: 'a4', week: 'monday', leap: 'feb', cover: 0, lang: 'en', title: 'For Anna', from: 'With love from Boris', entries: [
    { kind: 'b', d: 14, m: 3, y: 1986, name: 'Анна Щербакова' }, { kind: 'b', d: 29, m: 2, y: 1992, name: 'Nguyễn Thị Phượng' },
    { kind: 'other', d: 12, m: 6, y: 2015, name: 'Wedding day' }, { kind: 'b', d: 12, m: 6, y: '', name: 'Zoë' }, { kind: 'b', d: 1, m: 1, y: 2001, name: 'Đặng Quốc Hưng' },
    { kind: 'b', d: 31, m: 12, y: 1950, name: 'Grandma Maximiliana-Theodora von und zu Hohenstein-Ehrenberg' }, { kind: 'b', d: 7, m: 8, y: 1990, name: 'Їжак Ґалаґан' },
    { kind: 'b', d: 9, m: 10, y: 2019, name: 'Mia' }, { kind: 'b', d: 23, m: 10, y: 2021, name: 'Leo' }, { kind: 'other', d: 2, m: 9, y: '', name: 'School starts' }] };
