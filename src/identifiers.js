const types = {
  doi: ['DOI', 'doi', 'https://doi.org/'],
  pmid: ['PMID', 'pmid', 'https://pubmed.ncbi.nlm.nih.gov/'],
  arxiv: ['arXiv', 'arxiv_id', 'https://arxiv.org/abs/'],
  isbn: ['ISBN', 'isbn', 'https://search.worldcat.org/search?q=bn%3A'],
};

function reference(type, value) {
  const [label, param, base] = types[type];
  const encoded = encodeURIComponent(value);
  return {
    type,
    value,
    label,
    key: type + ':' + value.toLowerCase(),
    article: base + encoded.replaceAll('%2F', '/'),
    details: 'https://www.altmetric.com/details.php?' + param + '=' + encoded,
  };
}

function doi(raw) {
  let value = raw.trim().replace(/^doi:\s*/i, '');
  if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(value)) {
    try {
      value = decodeURIComponent(
        value.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').split(/[?#]/)[0]
      );
    } catch {
      return '';
    }
  }
  return /^10\.\d{4,9}\/[^\s"'<>?#\\]{1,512}$/i.test(value) && !/(^|\/)\.{1,2}(\/|$)/.test(value)
    ? value
    : '';
}

// Read identifiers only. Never copy a complete Extra field or arbitrary URL to the badge.
export function identify(item) {
  if (!item?.isRegularItem?.()) return null;
  const field = (name) => String(item.getField(name) || '').trim();
  const primary = doi(field('DOI'));
  if (primary) return reference('doi', primary);
  const extra = field('extra');
  const url = field('url');
  const main =
    doi(extra.match(/^\s*doi\s*[:：]\s*(\S+)/im)?.[1] || '') ||
    doi(url) ||
    doi(
      url.match(/\/(?:doi\/(?:abs\/|full\/|pdf\/)?|article\/)(10\.\d{4,9}\/[^?#\s]+)/i)?.[1] || ''
    );
  if (main) return reference('doi', main);

  const pmid =
    field('PMID').match(/^[0-9]{1,10}$/)?.[0] ||
    extra.match(/^\s*pmid\s*[:：]\s*(\d{1,10})\b/im)?.[1] ||
    url.match(
      /^https?:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov\/|(?:www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)(\d{1,10})\b/i
    )?.[1];
  if (pmid) return reference('pmid', pmid);

  const arxiv =
    extra.match(/^\s*arXiv(?: ID)?\s*[:：]\s*(\S+)/im)?.[1] ||
    url.match(/^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/([^?#]+)/i)?.[1] ||
    (/arxiv/i.test(field('repository') || field('archive')) &&
      (field('archiveID') || field('archiveLocation')));
  if (arxiv) {
    const value = arxiv.replace(/^arxiv:\s*/i, '').replace(/(?:v\d+)?(?:\.pdf)?\/?$/i, '');
    if (/^(?:\d{4}\.\d{4,5}|[a-z][a-z.-]+\/\d{7})$/i.test(value)) return reference('arxiv', value);
  }
  // A chapter's ISBN identifies the entire book, not the selected chapter.
  if (item.itemType === 'book') {
    const isbn = field('ISBN')
      .match(/\b(?:97[89][ -]?)?(?:\d[ -]?){9}[\dX]\b/i)?.[0]
      ?.replace(/[ -]/g, '');
    if (isbn) return reference('isbn', isbn);
  }
  return null;
}

export function detailsLink(ref, record, tab) {
  let url = /^\d+$/.test(record?.citation || '')
    ? 'https://www.altmetric.com/details.php?citation_id=' + record.citation
    : ref.details;
  if (tab === 'mendeley') return url + '#mendeley-demographics';
  if (tab && /^[a-z-]+$/.test(tab)) url += '&tab=' + tab;
  return url;
}
