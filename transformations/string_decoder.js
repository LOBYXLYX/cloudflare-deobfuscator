const { traverse, types: t } = require('@babel/core');
const generate = require('@babel/generator').default;
const vm = require('vm');

function stringDecoder(ast) {
    const ctx = vm.createContext();
    let decoderFuncName = null;
    let decodedStringsCount = 0;

    traverse(ast, {
        AssignmentExpression(path) {
            const left = path.node.left;
            const right = path.node.right;

            if (t.isIdentifier(left) && left.name.length == 2 && t.isObjectExpression(right) && right.properties.length > 0) {
                const objCode = generate(path.node).code;
                vm.runInContext(objCode, ctx);
                // path.remove() this here stops at the second visitor
            }
        }
    });
    traverse(ast, {
        FunctionDeclaration(path) {
            path.get('body').traverse({
                StringLiteral(scopePath) {
                    const value = scopePath.node.value;
                    if (value.length > 1000 && value.split('~').length > 500) {
                        vm.runInContext(generate(path.node).code, ctx);
                        path.remove();
                    }
                },
                AssignmentExpression(scopePath) {
                    const right = scopePath.node.right;

                    if (t.isBinaryExpression(right) && t.isNumericLiteral(right.right) && t.isIdentifier(right.left) && scopePath.node.operator == '=') {
                        const funcCode = generate(path.node).code;
                        const funcName = path.node.id.name;

                        if (funcCode.length < 200 && funcCode.includes(`${funcName} = function`)) {
                            decoderFuncName = funcName;
                            vm.runInContext(funcCode, ctx);
                            path.remove();
                            path.stop();
                        }
                    }
                }
            })
        }
    });

    traverse(ast, {
        CallExpression(path) {
            const args = path.node.arguments;
            if (t.isFunctionExpression(path.node.callee) && args[1] && t.isNumericLiteral(args[1]) && t.isIdentifier(args[0])) {
                vm.runInContext(`(${generate(path.node).code})`, ctx);
                path.stop();
            }
        }
    });

    traverse(ast, {
        CallExpression(path) {
            const args = path.node.arguments;
            if (
                t.isIdentifier(path.node.callee) 
                && args.length == 1 && 
                t.isMemberExpression(args[0]) &&
                t.isIdentifier(args[0].object) &&
                t.isIdentifier(args[0].property) && 
                args[0].computed === false
            ) {
                path.node.callee.name = decoderFuncName;
                const expressionCode = generate(path.node).code;
                const decodedString = vm.runInContext(expressionCode, ctx);
                path.replaceWith(t.StringLiteral(decodedString));
                decodedStringsCount++;
            } else if (
                t.isIdentifier(path.node.callee) &&
                path.node.callee.name.length == 2 &&
                args.length == 1 &&
                t.isNumericLiteral(args[0]) &&
                args[0].value > 100 && args[0].value < 1800
            ) {
                path.node.callee.name = decoderFuncName;
                const expressionCode = generate(path.node).code;
                const decodedString = vm.runInContext(expressionCode, ctx);
                path.replaceWith(t.StringLiteral(decodedString));
                decodedStringsCount++;
            }
        },
        AssignmentExpression(path) {
            // remove this shit
            const left = path.node.left;
            const right = path.node.right;

            if (t.isIdentifier(left) && left.name.length == 2 && t.isObjectExpression(right) && right.properties.length > 0) {
                path.remove();
            }
        }
    });
    console.log('Decoded', decodedStringsCount, 'Strings');
}

module.exports = { stringDecoder }; 