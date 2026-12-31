'use strict';
/**
 * Compatibility shim for markdown-it >= 14 (dist bundle no longer exposes
 * lib/token.js). markdown-it-toc-and-anchor only reads token fields, so a
 * field-compatible constructor is enough.
 */
function Token(type, tag, nesting) {
    this.type     = type;
    this.tag      = tag;
    this.attrs    = null;
    this.map      = null;
    this.nesting  = nesting;
    this.level    = 0;
    this.children = null;
    this.content  = '';
    this.markup   = '';
    this.info     = '';
    this.meta     = null;
    this.block    = false;
    this.hidden   = false;
}
Token.prototype.attrIndex = function (name) {
    if (!this.attrs) return -1;
    for (var i = 0; i < this.attrs.length; i++) if (this.attrs[i][0] === name) return i;
    return -1;
};
Token.prototype.attrPush = function (attr) { if (this.attrs) this.attrs.push(attr); else this.attrs = [attr]; };
Token.prototype.attrSet = function (name, value) {
    var idx = this.attrIndex(name), attrData = [name, value];
    if (idx < 0) this.attrPush(attrData); else this.attrs[idx] = attrData;
};
Token.prototype.attrGet = function (name) {
    var idx = this.attrIndex(name);
    return idx < 0 ? null : this.attrs[idx][1];
};
Token.prototype.attrJoin = function (name, value) {
    var idx = this.attrIndex(name);
    if (idx < 0) this.attrPush([name, value]);
    else this.attrs[idx][1] = this.attrs[idx][1] + ' ' + value;
};
module.exports = Token;
