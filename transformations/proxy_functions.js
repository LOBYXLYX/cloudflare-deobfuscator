const { traverse, types: t } = require('@babel/core');

function resolveProxyData(scopePath, proxyData, call_args) {
    if (proxyData.type == 'BinaryOp') {
        scopePath.replaceWith(t.binaryExpression(proxyData.operator, call_args[0], call_args[1]))
    } else if (proxyData.type == 'LogicalOp') {
        scopePath.replaceWith(t.logicalExpression(proxyData.operator, call_args[0], call_args[1]))
    } else if (proxyData.type == 'FuncCall') {
        let funcName = call_args[0]
        if (proxyData.paramsCount == 0) {
            scopePath.replaceWith(t.callExpression(funcName, []));
        } else {
            scopePath.replaceWith(t.callExpression(funcName, call_args.slice(1)));
        }
    } else if (proxyData.type == 'SeqProxyCall') {
        resolveProxyData(scopePath, proxyData.anotherProxy, call_args);
    }
}

function resolveProxyString(scopePath, proxyData) {
    if (proxyData.anotherProxy.anotherProxy) {
        resolveProxyString(scopePath, proxyData.anotherProxy);
    } else {
        scopePath.replaceWith(t.stringLiteral(proxyData.anotherProxy.value));
    }
}

function proxyFuncsRemover(ast) {
    const allProxyObjs = {}

    traverse(ast, {
        "FunctionDeclaration|FunctionExpression"(path) {
            const proxyObjs = {}
            path.get('body').traverse({
                AssignmentExpression(scopePath) {
                    /*
                        parse proxy normal objects, like:
                        d = {
                            'dETET': function(a) {
                                return a()
                            },
                            'OpVWg': fR(ol.d),
                            'IgBwO': function(a, R) {
                                return a(R)
                            },
                            'uQqcp': fR(ol.a),
                            'fpInR': fR(ol.R)
                        }
                    */

                    const left = scopePath.node.left;
                    let right = scopePath.node.right;

                    if (t.isIdentifier(left) && left.name.length == 1 && t.isObjectExpression(right) && right.properties.length > 0) {
                        right.properties.forEach((objProp, index) => {
                            if (t.isObjectProperty(objProp)) {
                                const prop = objProp.value;

                                if (t.isStringLiteral(prop)) {
                                    proxyObjs[objProp.key.value] = {
                                        type: 'String',
                                        value: prop.value
                                    };
                                    allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                } else if (t.isFunctionExpression(prop)) {
                                    const expression = prop.body.body[0].argument;
                                    if (t.isCallExpression(expression)) {
                                        const args = expression.arguments;
                                        proxyObjs[objProp.key.value] = {
                                            type: 'FuncCall',
                                            paramsCount: (args.length - 1) <= 0 ? 0 : args.length - 1 
                                        };
                                        allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                    } else if (t.isBinaryExpression(expression) || t.isLogicalExpression(expression)) {
                                        proxyObjs[objProp.key.value] = {
                                            type: t.isLogicalExpression(expression) ? 'LogicalOp' : 'BinaryOp',
                                            operator: expression.operator
                                        };
                                        allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                    } else if (t.isSequenceExpression(expression)) {
                                        /*
                                        'aoGcT': function (I, U, bp) {
                                            return bp = bC, P["TrzZO"](I, U);
                                        },
                                        */
                                        let secondExpression = expression.expressions[1];

                                        if (t.isMemberExpression(secondExpression.callee)) {
                                            let prop_id = secondExpression.callee.property.value;
                                            let call_args = secondExpression.arguments;
                                            let proxyData = allProxyObjs[prop_id] || proxyObjs[prop_id];

                                            proxyObjs[objProp.key.value] = {
                                                type: 'SeqProxyCall',
                                                paramsCount: (call_args.length - 1) <= 0 ? 0 : call_args.length - 1,
                                                anotherProxy: proxyData
                                            };
                                            allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                        }
                                    }
                                } else if (t.isMemberExpression(prop)) {
                                    /*
                                    d = {
                                        'rLraJ': P[bC(JB.R)],
                                        'rLraJ': P["rmjvX"],
                                    }
                                    */

                                    let prop_id = prop.property.value;
                                    let proxyData = allProxyObjs[prop_id] || proxyObjs[prop_id];

                                    proxyObjs[objProp.key.value] = {
                                        type: 'ProxyString',
                                        anotherProxy: proxyData
                                    };
                                    allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                }
                            }
                        });
                        scopePath.remove();
                    } else if (t.isSequenceExpression(right) && t.isObjectExpression(right.expressions[1])) {
                        /*
                        o = (b0 = Qy, {   <---- this sequence expression avoid parse the whole object
                        'AjmHD': function (N, J) {
                            return N === J;
                        },
                        'zOsUX': function (N, J) {
                            return J === N;
                        },
                        'sEJdt': function (N, J) {
                            return J === N;
                        },
                        'yLTTS': function (N, J, C) {
                            return N(J, C);
                        }
                        })
                        */
                        right = right.expressions[1];
                        for (let objProp of right.properties) {
                            if (t.isObjectProperty(objProp)) {
                                const prop = objProp.value;

                                if (t.isStringLiteral(prop)) {
                                    proxyObjs[objProp.key.value] = {
                                        type: 'String',
                                        id: objProp.key.value,
                                        value: prop.value
                                    };
                                    allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                } else if (t.isFunctionExpression(prop)) {
                                    const expression = prop.body.body[0].argument;
                                    if (t.isCallExpression(expression)) {
                                        const args = expression.arguments;
                                        proxyObjs[objProp.key.value] = {
                                            type: 'FuncCall',
                                            paramsCount: (args.length - 1) <= 0 ? 0 : args.length - 1 
                                        };
                                    } else if (t.isBinaryExpression(expression) || t.isLogicalExpression(expression)) {
                                        proxyObjs[objProp.key.value] = {
                                            type: t.isLogicalExpression(expression) ? 'LogicalOp' : 'BinaryOp',
                                            operator: expression.operator
                                        };
                                        allProxyObjs[objProp.key.value] = proxyObjs[objProp.key.value];
                                    }
                                }
                            }
                        };
                        scopePath.remove()
                    };
                },
                SequenceExpression(scopePath) {
                    /*
                    and:

                    R = {}, R["dYUlr"] = function (S, N) {
                    return N ^ S;
                    }, R["GeOHG"] = function (S, N) {
                    return N ^ S;
                    }, R["ssgIm"] = function (S, N) {
                    return N & S;
                    }, R["TyyQX"] = function (S, N) {
                    return N ^ S;
                    }, R["KBMlV"] = function (S, N) {
                    return S + N;
                    }, R["HbBWl"] = function (S, N) {
                    return N ^ S;
                    }, R["EcRHT"] = function (S, N) {
                    return S ^ N;
                    }
                    */

                    if (scopePath.node.expressions.length > 1) {
                        const expressions = scopePath.node.expressions;
                        if (t.isAssignmentExpression(expressions[0]) && t.isAssignmentExpression(expressions[1])) {
                            let rawMainObj = t.isObjectExpression(expressions[1].right) ? expressions[1].right : expressions[0].right;
                            let max_index = 1;
                            let mindex = 1;

                            if (t.isObjectExpression(rawMainObj) && rawMainObj.properties && rawMainObj.properties.length === 0) { // alternative else condition expressions[0].right;
                                expressions.forEach((expression, index) => {
                                    if (
                                        t.isAssignmentExpression(expression) && 
                                        t.isMemberExpression(expression.left) && 
                                        expression.left.computed && 
                                        t.isStringLiteral(expression.left.property) &&
                                        expression.left.property.value.length == 5
                                    ) {
                                        let prop = expression.right;
                                        let id = expression.left.property.value;

                                        if (t.isStringLiteral(prop)) {
                                            proxyObjs[id] = {
                                                type: 'String',
                                                id: id,
                                                value: prop.value
                                            };
                                            allProxyObjs[id] = proxyObjs[id];
                                        } else if (t.isFunctionExpression(prop)) {
                                            const _expression = prop.body.body[0].argument;
                                            if (t.isCallExpression(_expression)) {
                                                const args = _expression.arguments;
                                                proxyObjs[id] = {
                                                    type: 'FuncCall',
                                                    paramsCount: (args.length - 1) <= 0 ? 0 : args.length - 1 
                                                };
                                                allProxyObjs[id] = proxyObjs[id];
                                            } else if (t.isBinaryExpression(_expression) || t.isLogicalExpression(_expression)) {
                                                proxyObjs[id] = {
                                                    type: t.isLogicalExpression(_expression) ? 'LogicalOp' : 'BinaryOp',
                                                    operator: _expression.operator
                                                };
                                                allProxyObjs[id] = proxyObjs[id];
                                            }
                                        };
                                    };
                                    max_index = index;
                                });
                                for (let expr of scopePath.get('expressions')) {
                                    if (mindex == 0) {
                                        continue;
                                    };
                                    expr.remove();
                                    mindex++
                                }
                            }
                        }
                    }
                },
                CallExpression(scopePath) {
                    const call_args = scopePath.node.arguments;
                    if (
                        t.isMemberExpression(scopePath.node.callee) && 
                        t.isStringLiteral(scopePath.node.callee.property) && 
                        t.isIdentifier(scopePath.node.callee.object) &&
                        scopePath.node.callee.computed === true &&
                        scopePath.node.callee.object.name.length == 1 &&
                        scopePath.node.callee.property.value.length == 5
                    ) {
                        const member = scopePath.node.callee;
                        const prop_id = member.property.value;

                        let proxyData = proxyObjs[prop_id];

                        if (!proxyData)
                            return;

                        resolveProxyData(scopePath, proxyData, call_args);
                    }
                },
                MemberExpression(scopePath) {
                    if (
                        t.isStringLiteral(scopePath.node.property) && 
                        t.isIdentifier(scopePath.node.object) &&
                        scopePath.node.computed === true &&
                        scopePath.node.object.name.length == 1 &&
                        scopePath.node.property.value.length == 5
                    ) {
                        const prop_id = scopePath.node.property.value;
                        let proxyData = proxyObjs[prop_id] || allProxyObjs[prop_id];

                        if (!proxyData)
                            return;

                        let parentPath = scopePath.parentPath.node;

                        if (t.isAssignmentExpression(parentPath) && t.isStringLiteral(parentPath.right)) {
                            return;
                        }

                        if (proxyData.type == 'String') {
                            scopePath.replaceWith(t.stringLiteral(proxyData.value));
                        } else if (proxyData.type == 'ProxyString') {
                            resolveProxyString(scopePath, proxyData);
                        }
                    }
                }
            })
        }
    });
    console.log('Parsed', Object.keys(allProxyObjs).length, 'Proxy Functions')
}

module.exports = { proxyFuncsRemover };