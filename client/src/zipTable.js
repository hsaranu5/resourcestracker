import { loadChunk } from './loadChunk';

/**
 * The table of Kansas City ZIP centres (275 ZIPs), for a ZIP that holds no
 * mapped place: the list can't give such a ZIP a centre of its own, and
 * "No resources listed in 64102" was a wrong answer for downtown.
 *
 * Loaded on demand, as its own small file: a cold page asks for none of it,
 * and neither does a ZIP the list already knows.
 */
/** `retry`: this is a second try (loadChunk.js tells "no connection" from "page out of date"). */
export const loadZipTable = (retry = false) =>
  loadChunk(() => import(/* webpackChunkName: "kc-zips" */ './components/admin/kcZips.json'), { retry })
    .then((table) => table.default || table);
