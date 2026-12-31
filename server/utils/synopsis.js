const { parse } = require('parse5');

const BLOCK_TAGS = ['ADDRESS', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'DD', 'DL', 'DT', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'LI', 'OL', 'P', 'SECTION', 'TABLE', 'TR', 'UL'];
const STYLED_TAGS = ['B', 'STRONG', 'I', 'EM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'];
const HIDDEN_TAGS = ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'TEXTAREA', 'TITLE'];
const HEADING = /^\W*(praise for|acclaim for|don[’']t miss|look for|also by|(other|more)( \w+)? books by)\b/i;
const MAX_PLAIN_HEADING_LENGTH = 80;
const MIN_SYNOPSIS_LENGTH = 100;

const hasWords = (text) => /[\p{L}\p{N}]/u.test(text);
const getText = (line) => line.map((run) => run.text).join('').replace(/\s+/g, ' ').trim();
const isStyled = (line) => line.every((run) => run.isStyled || !hasWords(run.text));

const isHeading = (line) => {
    const text = getText(line);
    if (!HEADING.test(text)) return false;
    return line.find((run) => hasWords(run.text)).isStyled || (text.length <= MAX_PLAIN_HEADING_LENGTH && !/[.?]$/.test(text));
};

const getLines = (html) => {
    const source = /<[a-z/!]/i.test(html) ? html : html.replace(/\r?\n/g, '<br>');
    const lines = [[]];

    const visit = (node, isInStyle) => {
        for (const child of node.childNodes) {
            const name = child.nodeName.toUpperCase();
            if (name === '#TEXT') {
                lines.at(-1).push({ text: child.value, isStyled: isInStyle });
            } else if (name === 'BR') {
                lines.push([]);
            } else if (child.tagName && !HIDDEN_TAGS.includes(name)) {
                const isBlock = BLOCK_TAGS.includes(name);
                if (isBlock) lines.push([], []);
                visit(child, isInStyle || STYLED_TAGS.includes(name));
                if (isBlock) lines.push([], []);
            }
        }
    };

    const page = parse(source).childNodes.find((node) => node.nodeName === 'html');
    visit(page.childNodes.find((node) => node.nodeName === 'body'), false);
    return lines;
};

const getBlocks = (lines) => {
    const blocks = [[]];
    for (const line of lines) {
        if (getText(line) === '') blocks.push([]);
        else blocks.at(-1).push(...line, { text: ' ', isStyled: true });
    }
    return blocks.filter((block) => hasWords(getText(block)));
};

const getSynopsis = (html) => {
    if (typeof html !== 'string') return [];

    const lines = getLines(html);
    const headingIndex = lines.findIndex(isHeading);
    const allBlocks = getBlocks(lines);
    const blocks = headingIndex === -1 ? allBlocks : getBlocks(lines.slice(0, headingIndex));
    const withoutStyled = (list) => list.filter((block) => !isStyled(block));

    const choices = [withoutStyled(blocks), blocks, withoutStyled(allBlocks), allBlocks].map((list) => list.map(getText));
    return choices.find((paragraphs) => paragraphs.join('').length >= MIN_SYNOPSIS_LENGTH)
        ?? [choices[1], choices[3]].find((paragraphs) => paragraphs.length > 0)
        ?? [];
};

module.exports = { getSynopsis };
