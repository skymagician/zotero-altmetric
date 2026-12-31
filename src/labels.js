const sources = {
  news: ['新闻媒体', 'News outlets', '#e42b31'],
  'book-reviews': ['书评人', 'Book reviewers', '#58a349'],
  blogs: ['博客', 'Blogs', '#f29e12'],
  'policy-documents': ['政策来源', 'Policy sources', '#9d19a9'],
  twitter: ['X 用户', 'X users', '#4aafdc'],
  syllabi: ['课程大纲发布机构', 'Institutions with syllabi', '#aa7ec3'],
  patents: ['专利', 'Patents', '#e96221'],
  'peer-reviews': ['同行评议网站', 'Peer review sites', '#87bc42'],
  weibo: ['微博用户', 'Weibo users', '#d62b27'],
  facebook: ['Facebook 主页', 'Facebook pages', '#3658ba'],
  wikipedia: ['维基百科页面', 'Wikipedia pages', '#818087'],
  google: ['Google+ 用户', 'Google+ users', '#b1443e'],
  linkedin: ['LinkedIn 用户', 'LinkedIn users', '#137fa4'],
  reddit: ['Reddit 用户', 'Reddit users', '#ec6637'],
  pinterest: ['Pinterest 用户', 'Pinterest users', '#bf2933'],
  'research-highlights': ['研究亮点平台', 'Research highlights', '#ab4992'],
  qa: ['问答讨论', 'Q&A threads', '#a059ad'],
  video: ['YouTube 创作者', 'YouTube creators', '#c94436'],
  misc: ['其他提及', 'Other mentions', '#777e85'],
  guidelines: ['临床指南来源', 'Clinical guideline sources', '#3ea284'],
  bluesky: ['Bluesky 用户', 'Bluesky users', '#3294fe'],
  podcasts: ['播客', 'Podcasts', '#9262ba'],
  seminars: ['研讨会系列', 'Seminar series', '#37897d'],
  mendeley: ['Mendeley 读者', 'Mendeley readers', '#ce2328'],
  citeulike: ['CiteULike 读者', 'CiteULike readers', '#c5ad31'],
  connotea: ['Connotea 读者', 'Connotea readers', '#9ba0a4'],
};

export function labels(locale) {
  const zh = locale.startsWith('zh');
  const choose = (cn, en) => (zh ? cn : en);
  return {
    source(key) {
      const [cn, en, color] = sources[key] || [key, key, '#999'];
      return [choose(cn, en), color];
    },
    title: choose('Altmetric 关注分数', 'Altmetric Attention Score'),
    report: choose('查看完整报告', 'View full report'),
    lookup: choose('在 Altmetric 中查看', 'View on Altmetric'),
    noID: choose(
      '请为条目添加 DOI、PMID、arXiv ID 或图书 ISBN。',
      'Add a DOI, PMID, arXiv ID or book ISBN to this item.'
    ),
    empty: choose(
      'Altmetric 暂未提供该条目的关注数据。',
      'No attention data is currently available for this item.'
    ),
    error: choose(
      '无法加载 Altmetric 徽章，请检查网络后重试。',
      'Could not load the Altmetric badge. Check your connection and retry.'
    ),
    stale: choose(
      '更新失败，当前显示上次的结果。',
      'Could not refresh. Showing the last available data.'
    ),
    loading: choose('正在加载 Altmetric…', 'Loading Altmetric…'),
    refresh: choose('刷新', 'Refresh'),
    retry: choose('重试', 'Retry'),
    updated: choose('更新于 ', 'Updated '),
    refreshing: choose('更新中…', 'Refreshing…'),
    columns: {
      score: 'Altmetric',
      news: choose('Altmetric 新闻', 'Altmetric news'),
      'policy-documents': choose('Altmetric 政策', 'Altmetric policy'),
      twitter: choose('Altmetric X 用户', 'Altmetric X users'),
      mendeley: choose('Mendeley 读者', 'Mendeley readers'),
    },
  };
}
