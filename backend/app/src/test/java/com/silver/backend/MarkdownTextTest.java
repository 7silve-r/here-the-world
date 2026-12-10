package com.silver.backend;

import com.silver.backend.business.work.MarkdownText;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MarkdownTextTest {
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            # 标题 **重点**|标题 重点
            [链接文字](https://example.com)|链接文字
            ~~删除线~~ 和 `代码`|删除线 和 代码
            ![封面说明](https://example.com/image.png)|封面说明
            普通文字与 🌍|普通文字与 🌍
            """)
    void plainText(String source, String expected) {
        assertEquals(expected, MarkdownText.excerpt(source, 280));
    }

    @Test
    void summarizesDiagramsWithoutLeakingTheirSourceIntoCards() {
        assertEquals("笔记 图表 说明", MarkdownText.excerpt("笔记\n\n```mermaid\nflowchart TD\nA-->B\n```\n\n说明", 280));
    }

    @Test
    void blocksAndTasks() {
        String source = "# 标题\n\n> 引用\n\n- [x] 完成\n- [ ] 待办\n\n```java\nint n = 1;\n```";
        assertEquals("标题 引用 完成 待办 int n = 1;", MarkdownText.excerpt(source, 280));
    }

    @Test
    void tableCellsAreSeparated() {
        assertEquals("名称 数量 苹果 2", MarkdownText.excerpt("| 名称 | 数量 |\n| --- | --- |\n| 苹果 | 2 |", 280));
    }

    @Test
    void ignoresRawHtmlAndLinkDestinations() {
        String source = "<script>secret()</script>\n\n正文 <b>保留文字</b> [点击](javascript:alert(1))";
        assertEquals("正文 保留文字 点击", MarkdownText.excerpt(source, 280));
    }

    @Test
    void truncatesAfterParsingWithoutSplittingUnicode() {
        assertEquals("🌍".repeat(280), MarkdownText.excerpt("**" + "🌍".repeat(300) + "**", 280));
    }

    @Test
    void emptyContent() {
        assertEquals("", MarkdownText.excerpt("\n \n", 280));
        assertEquals("", MarkdownText.excerpt("<script>hidden</script>", 280));
    }
}
