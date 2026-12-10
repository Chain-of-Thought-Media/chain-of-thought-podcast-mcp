'use strict';

const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');

const newEpisode = require('./triggers/new_episode');
const findEpisode = require('./searches/find_episode');
const findTranscriptPassage = require('./searches/find_transcript_passage');
const getEpisode = require('./searches/get_episode');

module.exports = {
  version,
  platformVersion,
  flags: { cleanInputData: false },
  triggers: { [newEpisode.key]: newEpisode },
  searches: {
    [findEpisode.key]: findEpisode,
    [findTranscriptPassage.key]: findTranscriptPassage,
    [getEpisode.key]: getEpisode,
  },
  creates: {},
  resources: {},
};
