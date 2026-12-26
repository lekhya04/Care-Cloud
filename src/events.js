// A tiny message bus so one feature can react to another without importing it.
const { EventEmitter } = require('events');

module.exports = new EventEmitter();
