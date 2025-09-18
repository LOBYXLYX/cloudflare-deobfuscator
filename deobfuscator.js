const fs = require('fs');
const beautify = require('js-beautify');
const parser = require('@babel/parser');
const generate = require('@babel/generator').default;

const { stringDecoder } = require('./transformations/string_decoder');
const { proxyFuncsRemover } = require('./transformations/proxy_functions');
const { switchControlFlow } = require('./transformations/switch_control_flow');
const { sequenceExprBeautify } = require('./transformations/sequence_expr');
const { deadCodeRemover } = require('./transformations/dead_code');

function deobfuscate(source) {
    const ast = parser.parse(source);
    let start = Date.now()

    stringDecoder(ast);
    proxyFuncsRemover(ast);
    switchControlFlow(ast);
    sequenceExprBeautify(ast);
    deadCodeRemover(ast);

    let code = generate(ast).code;
    code = beautify(code, { indent_size: 4, space_in_empty_paren: true });
    console.log('took:', Date.now() - start, 'MS to deobfuscate code');

    fs.writeFileSync('output.js', code);
}

const code = fs.readFileSync('input.js', 'utf-8');
deobfuscate(code);