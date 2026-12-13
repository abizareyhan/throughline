// English (source) catalog: one file per namespace, merged here. Keys are flat and prefixed
// with their namespace ("auth.login.title"). Add a namespace = add a file + spread it below
// (and the same in ../id/index.ts).
import account from "./account";
import admin from "./admin";
import auth from "./auth";
import card from "./card";
import common from "./common";
import content from "./content";
import map from "./map";
import polish from "./polish";
import play from "./play";
import manuscript from "./manuscript";
import story from "./story";
import views from "./views";
import graphLayout from "./graphLayout";
import wiki from "./wiki";
import wikiAdmin from "./wikiAdmin";
import wikiHome from "./wikiHome";
import worldSettings from "./worldSettings";
import worldPanel from "./worldPanel";
import workspace from "./workspace";
import worlds from "./worlds";

const en = {
  ...common,
  ...account,
  ...admin,
  ...auth,
  ...worlds,
  ...workspace,
  ...worldSettings,
  ...worldPanel,
  ...card,
  ...content,
  ...wiki,
  ...wikiHome,
  ...wikiAdmin,
  ...manuscript,
  ...play,
  ...story,
  ...views,
  ...graphLayout,
  ...polish,
  ...map,
};

export default en;
