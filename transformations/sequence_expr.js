const { traverse, types: t } = require('@babel/core');

function sequenceExprBeautify(ast) {
    traverse(ast, {
        ExpressionStatement(path) {
            const expr = path.node.expression;
            if (t.isSequenceExpression(expr)) {
                const newStatements = expr.expressions.map(e =>
                    t.expressionStatement(e)
                );
                path.replaceWithMultiple(newStatements);
            }
        },

        ReturnStatement(path) {
            const arg = path.node.argument;
            if (t.isSequenceExpression(arg)) {
                const exprs = arg.expressions;
                const last = exprs[exprs.length - 1];

                const before = exprs
                    .slice(0, -1)
                    .map(e => t.expressionStatement(e));

                const newReturn = t.returnStatement(last);

                path.replaceWithMultiple([...before, newReturn]);
            }
        },

        IfStatement(path) {
            const test = path.node.test;
            if (t.isSequenceExpression(test)) {
                const exprs = test.expressions;
                const last = exprs[exprs.length - 1];

                const before = exprs
                    .slice(0, -1)
                    .map(e => t.expressionStatement(e));

                const newIf = t.ifStatement(last, path.node.consequent, path.node.alternate);

                path.replaceWithMultiple([...before, newIf]);
            }
        }
    });

    traverse(ast, {
        ForStatement(path) {
            if (t.isEmptyStatement(path.node.body)) {
                const update = path.node.update;

                if (t.isSequenceExpression(update)) {
                    const exprs = update.expressions;

                    path.node.update = exprs[exprs.length - 1];

                    const bodyStatements = exprs
                        .slice(0, -1)
                        .map(e => t.expressionStatement(e));

                    path.node.body = t.blockStatement(bodyStatements);
                }
            }
        },
    });

    traverse(ast, {
        SequenceExpression(path) {
            const node = path.node;
            if (!node || !node.expressions || node.expressions.length < 2) return;

            const expressions = node.expressions;
            const prev = expressions.slice(0, -1);
            const last = expressions[expressions.length - 1];
            const stmtParent = path.getStatementParent();
            if (!stmtParent) {
                return;
            }

            const parent = path.parentPath;
            const canHoist =
                parent.isExpressionStatement() ||
                (parent.isAssignmentExpression() && parent.node.right === node) ||
                (parent.isVariableDeclarator() && parent.node.init === node) ||
                (parent.isReturnStatement() && parent.node.argument === node) ||
                (parent.isForStatement() && (parent.node.init === node || parent.node.test === node || parent.node.update === node));

            if (!canHoist) {
                return;
            }

            const stmts = prev.map(expr => t.expressionStatement(t.cloneNode(expr, true)));
            stmtParent.insertBefore(stmts);

            path.replaceWith(t.cloneNode(last, true));
        }
    });
}

module.exports = { sequenceExprBeautify };