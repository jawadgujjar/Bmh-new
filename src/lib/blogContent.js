// Shared (server + browser): adds ids to the article's h2-h4 headings and builds
// the table of contents for a blog post.

const stripHtmlTags = (html) => {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
};

const slugify = (text) => {
  const cleanText = stripHtmlTags(text);
  return cleanText.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
};

// Adds ids to h2-h4 and builds the table of contents (used on the server and in the browser)
export const prepareBlogPost = (data) => {
  let toc = [];
  let count = 0;
  let contentWithIds = (data.fullContent || '').replace(
    /<h([2-4])([^>]*)>(.*?)<\/h\1>/gi,
    (match, level, attrs, text) => {
      const cleanText = stripHtmlTags(text);
      const headingId = `${slugify(cleanText)}-${count}`;
      toc.push({ id: headingId, title: cleanText, level: Number(level) });
      count++;
      return attrs.includes('id=') ? match : `<h${level} id="${headingId}"${attrs}>${text}</h${level}>`;
    }
  );
  return { post: { ...data, fullContent: contentWithIds }, toc: toc.filter(item => item.title) };
};
