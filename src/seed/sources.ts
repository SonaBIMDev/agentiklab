import type { SourceRef } from '../domain/types';

/** Sources du cahier des charges §15, consultées le 30/11/2026. */
const verifiedAt = '2026-11-30';

export const SOURCES = {
  S1: {
    code: 'S1', label: 'HARMAN, Kentmere PAN 200, fiche technique', edition: 'mars 2025', page: 'p. 1–4', verifiedAt,
    url: 'https://www.ilfordphoto.com/wp/wp-content/uploads/2025/05/KENTMERE-PAN-200-260325.pdf',
  },
  S2: {
    code: 'S2', label: 'HARMAN, Kentmere PAN 400, fiche technique', edition: 'juillet 2022', page: 'p. 1–4', verifiedAt,
    url: 'https://www.ilfordphoto.com/wp/wp-content/uploads/2022/12/KENTMERE-PAN-400_04_07_22.pdf',
  },
  S3: {
    code: 'S3', label: 'Digitaltruth, Massive Dev Chart, Kentmere / Rodinal', verifiedAt,
    url: 'https://www.digitaltruth.com/devchart.php?Developer=Rodinal&Film=Kentmere%25&TempUnits=C&TimeUnits=D&mdc=Search',
  },
  S4: { code: 'S4', label: 'ADOX, Rodinal / Adonal', verifiedAt, url: 'https://www.adox.de/adox-film-developer/rodinal-adonal/' },
  S5: { code: 'S5', label: 'ADOX, Adostop Eco', verifiedAt, url: 'https://www.adox.de/adostop-eco-2/' },
  S6: {
    code: 'S6', label: 'ILFORD, Rapid Fixer, fiche technique', edition: 'juillet 2010', page: 'p. 2, 4, 5', verifiedAt,
    url: 'https://www.ilfordphoto.com/amfile/file/download/file/1833/product/711/',
  },
  S7: { code: 'S7', label: 'FOMA, Fotonal', verifiedAt, url: 'https://www.foma.cz/en/catalogue-fotonal-detail-293' },
} satisfies Record<string, SourceRef>;
