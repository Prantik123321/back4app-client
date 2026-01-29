// Minimal cloud functions
Parse.Cloud.define('saveTranslation', async (request) => {
  const { original, translated, language } = request.params;
  
  const Translation = Parse.Object.extend('Translation');
  const translation = new Translation();
  
  return translation.save({
    original,
    translated,
    language,
    user: request.user || null,
    createdAt: new Date()
  });
});

Parse.Cloud.define('getTranslations', async (request) => {
  const Translation = Parse.Object.extend('Translation');
  const query = new Parse.Query(Translation);
  
  if (request.user) {
    query.equalTo('user', request.user);
  }
  
  query.descending('createdAt');
  query.limit(50);
  
  return query.find();
});