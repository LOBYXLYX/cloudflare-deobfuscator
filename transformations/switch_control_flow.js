const { traverse, types: t } = require('@babel/core');

function propName(prop) {
    if (!prop) return null;
    if (t.isIdentifier(prop)) return prop.name;
    if (t.isStringLiteral(prop)) return prop.value;
    return null;
}

function isSplitCall(expr) {
    if (!t.isCallExpression(expr)) return false;
    const callee = expr.callee;
    if (!t.isMemberExpression(callee)) return false;
    if (propName(callee.property) !== "split") return false;
    return t.isStringLiteral(callee.object);
}

function switchCases(patternFlow, forNode) {
    let switchNode = null;

    if (!forNode.body.body) {
        return;
    }
    for (const stmt of forNode.body.body) {
        if (t.isSwitchStatement(stmt)) {
            switchNode = stmt;
            break;
        }
    }
    if (!switchNode) return null;

    const cases = {};
    for (const caseNode of switchNode.cases) {
        const lbl = caseNode.test.value;
        const stmts = caseNode.consequent.filter(
            (s) => !t.isBreakStatement(s) && !t.isContinueStatement(s)
        );
        cases[lbl] = stmts;
    }

    const out = [];
    for (const lbl of patternFlow) {
        if (cases[lbl]) {
            out.push(...cases[lbl]);
        }
    }
    return out;
}

function switchControlFlow(ast) {
    let parsedSwitchsControlCount = 0;
    /*
    this dont remove this control flow type;

        for (b = 0; !![];) {
        switch (f[b++]) {
            case '0':
            return h;
            case '1':
            h = aR["createElement"]("div");
            continue;
            case '2':
            h["innerHTML"] = a;
            continue;
            case '3':
            aa["_cf_chl_opt"]["eyNpQ6"]["querySelector"](".main-wrapper")["appendChild"](h);
            continue;
            case '4':
            h["classList"]["add"]("overlay");
            continue;
        }
        break;
        }
    }
    */
    traverse(ast, {
        ForStatement(path) {
            const init = path.node.init;
            if (!t.isSequenceExpression(init)) return;

            for (const expr of init.expressions) {
                if (t.isAssignmentExpression(expr) && isSplitCall(expr.right)) {
                    const callee = expr.right.callee;
                    const pattern = callee.object.value.split("|");
                    const ordered = switchCases(pattern, path.node);

                    if (ordered) {
                        if (!Array.isArray(path.parent.body) && !t.isBlockStatement(path.parent)) {
                            path.replaceWith(t.blockStatement(ordered));
                            parsedSwitchsControlCount++;
                        } else {
                            parsedSwitchsControlCount++;
                            path.replaceWithMultiple(ordered);
                        }
                        return;
                    }
                }
            }
        }
    });
    console.log('Parsed', parsedSwitchsControlCount, 'Switch Control Flow')
}

module.exports = { switchControlFlow };