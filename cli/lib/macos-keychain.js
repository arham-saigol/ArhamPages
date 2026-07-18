ObjC.import("Foundation");
ObjC.import("Security");

function dictionary() {
  return $.NSMutableDictionary.alloc.init;
}

function set(dictionaryValue, key, value) {
  dictionaryValue.setObjectForKey(value, key);
}

function baseQuery(service, account) {
  const query = dictionary();
  set(query, $.kSecClass, $.kSecClassGenericPassword);
  set(query, $.kSecAttrService, $(service));
  set(query, $.kSecAttrAccount, $(account));
  return query;
}

function readStdin() {
  return $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
}

function fail(action, status) {
  throw new Error(`Keychain ${action} failed with status ${status}`);
}

function store(service, account) {
  const query = baseQuery(service, account);
  const secret = readStdin();
  const update = dictionary();
  set(update, $.kSecValueData, secret);
  let status = $.SecItemUpdate(query, update);
  if (status === $.errSecItemNotFound) {
    set(query, $.kSecValueData, secret);
    status = $.SecItemAdd(query, null);
  }
  if (status !== $.errSecSuccess) fail("write", status);
  return "";
}

function load(service, account) {
  const query = baseQuery(service, account);
  set(query, $.kSecReturnData, $.kCFBooleanTrue);
  set(query, $.kSecMatchLimit, $.kSecMatchLimitOne);
  const result = Ref();
  const status = $.SecItemCopyMatching(query, result);
  if (status !== $.errSecSuccess) fail("read", status);
  const value = $.NSString.alloc.initWithDataEncoding(result[0], $.NSUTF8StringEncoding);
  return ObjC.unwrap(value);
}

function run(argumentsList) {
  const [action, service, account] = argumentsList;
  if (!action || !service || !account) throw new Error("Keychain helper arguments are incomplete");
  if (action === "store") return store(service, account);
  if (action === "load") return load(service, account);
  throw new Error(`Unknown Keychain action: ${action}`);
}
