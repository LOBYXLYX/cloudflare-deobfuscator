const { traverse, types: t } = require('@babel/core');

function deadCodeRemover(ast) {
    let remvodDeadConditionsCount = 0;

    traverse(ast, {
        IfStatement(path) { // if '2rfwe' === 'r233w'
            const evaluated = path.get('test').evaluate();

            if (evaluated.confident) {
                if (evaluated.value) {
                    if (t.isBlockStatement(path.node.consequent)) {
                        path.replaceWithMultiple(path.node.consequent.body);
                    } else {
                        path.replaceWith(path.node.consequent);
                    }
                } else {
                    if (path.node.alternate) {
                        if (t.isBlockStatement(path.node.alternate)) {
                            path.replaceWithMultiple(path.node.alternate.body);
                            remvodDeadConditionsCount++;
                        } else {
                            path.replaceWith(path.node.alternate);
                            remvodDeadConditionsCount++;
                        }
                    } else {
                        path.remove();
                    }
                }
            }
        },
        ConditionalExpression(path) { // tenary operators 
            const evaluated = path.get('test').evaluate();

            if (evaluated.confident) {
                if (evaluated.value) {
                    path.replaceWith(path.node.consequent);
                    remvodDeadConditionsCount++;
                } else {
                    path.replaceWith(path.node.alternate);
                    remvodDeadConditionsCount++;
                }
            }
        }
    });
    console.log('Removed', remvodDeadConditionsCount, 'Dead Conditions');
}

module.exports = { deadCodeRemover };