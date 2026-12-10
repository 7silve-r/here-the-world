package com.silver.backend.business.work;

import com.silver.backend.common.Values;
import org.commonmark.ext.gfm.strikethrough.StrikethroughExtension;
import org.commonmark.ext.gfm.tables.TableCell;
import org.commonmark.ext.gfm.tables.TablesExtension;
import org.commonmark.ext.task.list.items.TaskListItemsExtension;
import org.commonmark.node.*;
import org.commonmark.parser.Parser;

import java.util.List;

public final class MarkdownText {
    private static final Parser PARSER = Parser.builder().extensions(List.of(
            TablesExtension.create(), StrikethroughExtension.create(), TaskListItemsExtension.create())).build();

    private MarkdownText() {}

    public static String excerpt(String source, int max) {
        StringBuilder text = new StringBuilder();
        PARSER.parse(source).accept(new AbstractVisitor() {
            @Override
            public void visit(Text node) {
                text.append(node.getLiteral());
            }

            @Override
            public void visit(Code node) {
                text.append(node.getLiteral());
            }

            @Override
            public void visit(FencedCodeBlock node) {
                String language = node.getInfo().strip().split("\\s+", 2)[0];
                if ("mermaid".equalsIgnoreCase(language) || "flowchart".equalsIgnoreCase(language)) {
                    text.append("图表 ");
                } else text.append(node.getLiteral()).append(' ');
            }

            @Override
            public void visit(IndentedCodeBlock node) {
                text.append(node.getLiteral()).append(' ');
            }

            @Override
            public void visit(SoftLineBreak node) {
                text.append(' ');
            }

            @Override
            public void visit(HardLineBreak node) {
                text.append(' ');
            }

            @Override
            public void visit(HtmlBlock node) { }

            @Override
            public void visit(HtmlInline node) { }

            @Override
            protected void visitChildren(Node parent) {
                super.visitChildren(parent);
                if (parent instanceof Block || parent instanceof TableCell) text.append(' ');
            }
        });
        return Values.excerpt(text.toString().replaceAll("(?U)\\s+", " ").strip(), max);
    }
}
